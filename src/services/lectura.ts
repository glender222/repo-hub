/**
 * Lectura de un proyecto real: la rama hub (con el token del owner), el equipo y
 * la actividad (de la base). Las ramas de trabajo llegan con la sincronización (HU-08).
 */
import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { descifrar } from "@/adapters/crypto";
import { getDb } from "@/adapters/db/client";
import { actividad, membresias, miembros, proyectos } from "@/adapters/db/schema";
import { RamaHub } from "@/adapters/github/rama-hub";
import { ArchivoInvalido, leerConfig, leerDecision, leerItem, RUTAS } from "@/domain/markdown";
import type { Decision, Item } from "@/domain/schemas";
import { compararIds, construirProyecto, iniciales, type Evento, type Proyecto } from "@/domain/vista";
import { getEnv } from "@/env";

export type ProyectoCargado = {
  proyecto: Proyecto;
  id: number;
  rol: "owner" | "miembro";
  /** Archivos de la rama hub que no cumplen el esquema (no se muestran). */
  invalidos: string[];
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

export async function cargarProyecto(owner: string, repo: string, miembroId: number): Promise<ProyectoCargado | null> {
  const fila = await proyectoDelMiembro(owner, repo, miembroId);
  if (!fila) return null;
  const { p, rol } = fila;
  const db = getDb();
  const hub = ramaHubDe(p);
  const invalidos: string[] = [];

  async function leerTodos<T>(carpeta: string, leer: (texto: string, ruta: string) => T): Promise<T[]> {
    const archivos = (await hub.listar(carpeta)).filter((f) => f.nombre.endsWith(".md"));
    const leidos = await Promise.all(
      archivos.map(async (f) => {
        const a = await hub.leer(f.ruta);
        if (!a) return null;
        try {
          return leer(a.contenido, f.ruta);
        } catch (e) {
          if (e instanceof ArchivoInvalido) {
            invalidos.push(f.ruta);
            return null;
          }
          throw e;
        }
      }),
    );
    return leidos.filter((x): x is Awaited<T> => x !== null) as T[];
  }

  const [archivoConfig, items, decisiones, equipo, eventos] = await Promise.all([
    hub.leer(RUTAS.config),
    leerTodos<Item>(RUTAS.items, leerItem),
    leerTodos<Decision>(RUTAS.decisiones, leerDecision),
    db
      .select({ handle: miembros.handle, nombre: miembros.nombre, rol: membresias.rol })
      .from(membresias)
      .innerJoin(miembros, eq(miembros.id, membresias.miembroId))
      .where(eq(membresias.proyectoId, p.id)),
    db.select().from(actividad).where(eq(actividad.proyectoId, p.id)).orderBy(desc(actividad.creada)).limit(300),
    db
      .update(membresias)
      .set({ ultimoAcceso: new Date() })
      .where(and(eq(membresias.proyectoId, p.id), eq(membresias.miembroId, miembroId))),
  ]);

  const config = archivoConfig ? leerConfig(archivoConfig.contenido) : leerConfig(`clave: ${p.clave}\n`);

  const proyecto = construirProyecto({
    nombre: p.repoNombre,
    repo: { owner: p.repoOwner, nombre: p.repoNombre },
    config,
    miembros: equipo.map((m) => ({
      handle: m.handle,
      nombre: m.nombre ?? m.handle,
      iniciales: iniciales(m.nombre ?? m.handle),
      rol: m.rol,
      agente: null,
    })),
    items: items.sort((a, b) => compararIds(a.id, b.id)),
    decisiones,
    ramas: [],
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
    ahora: new Date().toISOString(),
  });
  return { proyecto, id: p.id, rol, invalidos, hub };
}
