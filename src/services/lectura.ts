/**
 * Lectura de un proyecto real desde el índice en PostgreSQL: ítems, decisiones,
 * config y ramas (los mantiene la sincronización y cada escritura), más el
 * equipo, sus agentes y la actividad.
 */
import "server-only";
import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { descifrar } from "@/adapters/crypto";
import { getDb } from "@/adapters/db/client";
import {
  actividad,
  decisionesIndice,
  edicionesExternas,
  itemsIndice,
  membresias,
  miembros,
  proyectos,
  ramas,
  tokensAgente,
} from "@/adapters/db/schema";
import { explicar } from "@/adapters/errores";
import { RamaHub } from "@/adapters/github/rama-hub";
import { leerConfig } from "@/domain/markdown";
import { Config, type Decision, type Item } from "@/domain/schemas";
import {
  compararIds,
  construirProyecto,
  iniciales,
  nombreAgente,
  type Evento,
  type Proyecto,
  type Rama,
} from "@/domain/vista";
import { getEnv } from "@/env";
import { clavesDescartadas } from "./alertas";

export type ExternaVista = {
  sha: string;
  autor: string;
  mensaje: string;
  archivos: string[];
  /** Todos sus archivos cumplen el esquema, así que se puede aceptar. */
  cumple: boolean;
};

export type ProyectoCargado = {
  proyecto: Proyecto;
  id: number;
  ownerId: number;
  rol: "owner" | "miembro";
  plan: "gratis" | "team";
  /** Archivos de la rama hub que no cumplen el esquema (no se muestran). */
  invalidos: string[];
  /** Commits en la rama hub que no hizo hub-bot y siguen sin resolver (HU-20). */
  externas: ExternaVista[];
  /** Por qué falló la primera sincronización. El proyecto abre igual, para reintentar. */
  errorSync: string | null;
  hub: RamaHub;
};

/** Fila del proyecto si el miembro pertenece a él; null si no existe o no es miembro. */
export async function proyectoDelMiembro(owner: string, repo: string, miembroId: number) {
  const [fila] = await getDb()
    .select({ p: proyectos, rol: membresias.rol })
    .from(proyectos)
    .innerJoin(membresias, and(eq(membresias.proyectoId, proyectos.id), eq(membresias.miembroId, miembroId)))
    .where(
      and(sql`lower(${proyectos.repoOwner}) = lower(${owner})`, sql`lower(${proyectos.repoNombre}) = lower(${repo})`),
    );
  return fila ?? null;
}

export function ramaHubDe(p: { repoOwner: string; repoNombre: string; tokenOwnerCifrado: string }) {
  return RamaHub.conToken(descifrar(p.tokenOwnerCifrado, getEnv().ENCRYPTION_KEY), {
    owner: p.repoOwner,
    repo: p.repoNombre,
  });
}

/**
 * Lee el proyecto desde el índice (base). Si nunca se sincronizó, sincroniza
 * primero; si eso falla, el proyecto abre vacío y con el motivo (HU-24).
 */
export async function cargarProyecto(
  owner: string,
  repo: string,
  miembro: { id: number; handle: string },
): Promise<ProyectoCargado | null> {
  let fila = await proyectoDelMiembro(owner, repo, miembro.id);
  if (!fila) return null;
  const hub = ramaHubDe(fila.p);
  let errorSync: string | null = null;
  if (!fila.p.ultimaSync) {
    const { sincronizar } = await import("./sincronizacion");
    try {
      await sincronizar({
        proyectoId: fila.p.id,
        miembroId: miembro.id,
        clave: fila.p.clave,
        hub,
        actor: { miembro: miembro.handle, via: "ui" },
        esOwner: fila.rol === "owner",
      });
      fila = (await proyectoDelMiembro(owner, repo, miembro.id))!;
    } catch (e) {
      errorSync = explicar(e);
    }
  }
  const { p, rol } = fila;
  const db = getDb();

  const [items, decisiones, filasRamas, equipo, agentes, eventos, , descartadas, externas] = await Promise.all([
    db.select({ datos: itemsIndice.datos }).from(itemsIndice).where(eq(itemsIndice.proyectoId, p.id)),
    db.select({ datos: decisionesIndice.datos }).from(decisionesIndice).where(eq(decisionesIndice.proyectoId, p.id)),
    db.select().from(ramas).where(eq(ramas.proyectoId, p.id)),
    db
      .select({ id: miembros.id, handle: miembros.handle, nombre: miembros.nombre, rol: membresias.rol })
      .from(membresias)
      .innerJoin(miembros, eq(miembros.id, membresias.miembroId))
      .where(eq(membresias.proyectoId, p.id)),
    db
      .select({ id: tokensAgente.id, miembroId: tokensAgente.miembroId, producto: tokensAgente.producto })
      .from(tokensAgente)
      .where(and(eq(tokensAgente.proyectoId, p.id), isNull(tokensAgente.revocado)))
      .orderBy(desc(tokensAgente.creado)),
    db.select().from(actividad).where(eq(actividad.proyectoId, p.id)).orderBy(desc(actividad.creada)).limit(300),
    db
      .update(membresias)
      .set({ ultimoAcceso: new Date() })
      .where(and(eq(membresias.proyectoId, p.id), eq(membresias.miembroId, miembro.id))),
    clavesDescartadas(p.id),
    db
      .select()
      .from(edicionesExternas)
      .where(and(eq(edicionesExternas.proyectoId, p.id), eq(edicionesExternas.estado, "abierta")))
      .orderBy(asc(edicionesExternas.fecha)),
  ]);

  const config = p.config ? Config.parse(p.config) : leerConfig(`clave: ${p.clave}\n`);
  const agenteDe = (m: { id: number; handle: string }) => {
    const t = agentes.find((a) => a.miembroId === m.id);
    return t ? { id: nombreAgente(t.producto, m.handle), producto: t.producto } : null;
  };

  const proyecto = construirProyecto({
    nombre: p.repoNombre,
    repo: { owner: p.repoOwner, nombre: p.repoNombre },
    config,
    miembros: equipo.map((m) => ({
      handle: m.handle,
      nombre: m.nombre ?? m.handle,
      iniciales: iniciales(m.nombre ?? m.handle),
      rol: m.rol,
      agente: agenteDe(m),
    })),
    items: items.map((i) => i.datos as Item).sort((a, b) => compararIds(a.id, b.id)),
    decisiones: decisiones.map((d) => d.datos as Decision),
    ramas: filasRamas.map((r): Rama => ({
      nombre: r.nombre,
      autor: r.autor,
      archivos: r.archivos,
      ultimoCommit: r.ultimoCommit.toISOString(),
      sha: r.sha ?? undefined,
      pr: r.pr ?? null,
    })),
    actividad: eventos.map((e): Evento => ({
      itemId: e.itemId,
      tareaId: e.tareaId,
      decisionId: e.decisionId,
      accion: e.accion,
      descripcion: e.descripcion,
      actor: e.actor,
      via: e.via,
      sha: e.sha,
      creada: e.creada.toISOString(),
    })),
    ultimaSync: p.ultimaSync?.toISOString() ?? null,
    descartadas,
    ahora: new Date().toISOString(),
  });
  return {
    proyecto,
    id: p.id,
    ownerId: p.ownerId,
    rol,
    plan: p.plan,
    invalidos: p.archivosInvalidos,
    externas: externas.map((e) => ({
      sha: e.sha,
      autor: e.autor,
      mensaje: e.mensaje,
      archivos: e.archivos,
      cumple: !e.archivos.some((a) => p.archivosInvalidos.includes(a)),
    })),
    errorSync,
    hub,
  };
}
