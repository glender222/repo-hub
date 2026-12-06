/**
 * HU-08 · Sincronizar: lee la rama hub y reconstruye el índice (ítems,
 * decisiones, config), y trae las ramas y PRs activos con sus archivos.
 * Las escrituras de la app también actualizan el índice (indexarItem/indexarDecision),
 * así que la sincronización solo hace falta para lo que cambió fuera de la app.
 */
import "server-only";
import { and, eq, notInArray, sql } from "drizzle-orm";
import { getDb } from "@/adapters/db/client";
import { actividad, decisionesIndice, edicionesExternas, itemsIndice, proyectos, ramas } from "@/adapters/db/schema";
import { enParalelo, leerRamas } from "@/adapters/github/repo";
import type { RamaHub } from "@/adapters/github/rama-hub";
import { ArchivoInvalido, leerConfig, leerDecision, leerItem } from "@/domain/markdown";
import { RUTAS } from "@/domain/rutas";
import { Config, type Decision, type Item } from "@/domain/schemas";
import { itemDeRama } from "@/domain/vinculos";
import type { Contexto } from "./contexto";
import { revisarRamaHub } from "./externas";

export type HubLeido = {
  config: Config;
  items: { item: Item; sha: string }[];
  decisiones: { decision: Decision; sha: string }[];
  invalidos: string[];
};

/**
 * Lee toda la rama hub. Los archivos que no cumplen el esquema van a `invalidos`; si
 * es config.yml, vale `respaldo` (la última que sí cumplía).
 */
export async function leerHub(hub: RamaHub, respaldo: Config): Promise<HubLeido> {
  const invalidos: string[] = [];
  async function todos<T>(carpeta: string, leer: (texto: string, ruta: string) => T) {
    const archivos = (await hub.listar(carpeta)).filter((f) => f.nombre.endsWith(".md"));
    const leidos = await enParalelo(archivos, 8, async (f) => {
      const a = await hub.leer(f.ruta);
      if (!a) return null;
      try {
        return { valor: leer(a.contenido, f.ruta), sha: a.sha };
      } catch (e) {
        if (e instanceof ArchivoInvalido) {
          invalidos.push(f.ruta);
          return null;
        }
        throw e;
      }
    });
    return leidos.filter((x): x is { valor: T; sha: string } => x !== null);
  }
  const [archivoConfig, items, decisiones] = await Promise.all([
    hub.leer(RUTAS.config),
    todos(RUTAS.items, leerItem),
    todos(RUTAS.decisiones, leerDecision),
  ]);
  let config = respaldo;
  try {
    if (archivoConfig) config = leerConfig(archivoConfig.contenido);
  } catch (e) {
    if (!(e instanceof ArchivoInvalido)) throw e;
    invalidos.push(RUTAS.config);
  }
  return {
    config,
    items: items.map((x) => ({ item: x.valor, sha: x.sha })),
    decisiones: decisiones.map((x) => ({ decision: x.valor, sha: x.sha })),
    invalidos: invalidos.sort(),
  };
}

export async function indexarItem(proyectoId: number, item: Item, sha: string) {
  await getDb()
    .insert(itemsIndice)
    .values({ proyectoId, itemId: item.id, sha, datos: item })
    .onConflictDoUpdate({
      target: [itemsIndice.proyectoId, itemsIndice.itemId],
      set: { sha, datos: item, actualizado: new Date() },
    });
}

export async function indexarDecision(proyectoId: number, d: Decision, sha: string) {
  await getDb()
    .insert(decisionesIndice)
    .values({ proyectoId, decisionId: d.id, itemId: d.item, sha, datos: d })
    .onConflictDoUpdate({
      target: [decisionesIndice.proyectoId, decisionesIndice.decisionId],
      set: { itemId: d.item, sha, datos: d, actualizado: new Date() },
    });
}

export async function indexarConfig(proyectoId: number, config: Config) {
  await getDb().update(proyectos).set({ config }).where(eq(proyectos.id, proyectoId));
}

export type ResultadoSync = {
  items: number;
  decisiones: number;
  ramas: number;
  vinculadas: number;
  invalidos: string[];
  /** Commits nuevos en la rama hub que no hizo hub-bot (HU-20). */
  externas: number;
  ms: number;
};

export async function sincronizar(ctx: Contexto): Promise<ResultadoSync> {
  const inicio = Date.now();
  const db = getDb();
  const id = ctx.proyectoId;
  const [previo] = await db
    .select({ hubSha: proyectos.hubSha, config: proyectos.config })
    .from(proyectos)
    .where(eq(proyectos.id, id));
  // Antes de leer los archivos: un commit que llegue entretanto se revisa en la próxima sincronización.
  const revision = await revisarRamaHub(ctx.hub, previo?.hubSha ?? null);
  const hub = await leerHub(ctx.hub, Config.parse(previo?.config ?? { clave: ctx.clave }));
  const ramasRepo = await leerRamas(ctx.hub.octokit, ctx.hub.repo, {
    base: hub.config.rama_base,
    diasActividad: hub.config.dias_actividad,
  });

  await db.transaction(async (tx) => {
    // Índice de la rama hub: se reemplaza completo (lo que ya no está, se borra).
    const ids = hub.items.map((x) => x.item.id);
    const decs = hub.decisiones.map((x) => x.decision.id);
    await tx
      .delete(itemsIndice)
      .where(and(eq(itemsIndice.proyectoId, id), ids.length ? notInArray(itemsIndice.itemId, ids) : sql`true`));
    await tx
      .delete(decisionesIndice)
      .where(
        and(
          eq(decisionesIndice.proyectoId, id),
          decs.length ? notInArray(decisionesIndice.decisionId, decs) : sql`true`,
        ),
      );
    for (const { item, sha } of hub.items) {
      await tx
        .insert(itemsIndice)
        .values({ proyectoId: id, itemId: item.id, sha, datos: item })
        .onConflictDoUpdate({
          target: [itemsIndice.proyectoId, itemsIndice.itemId],
          set: { sha, datos: item, actualizado: new Date() },
        });
    }
    for (const { decision, sha } of hub.decisiones) {
      await tx
        .insert(decisionesIndice)
        .values({ proyectoId: id, decisionId: decision.id, itemId: decision.item, sha, datos: decision })
        .onConflictDoUpdate({
          target: [decisionesIndice.proyectoId, decisionesIndice.decisionId],
          set: { itemId: decision.item, sha, datos: decision, actualizado: new Date() },
        });
    }

    await tx.delete(ramas).where(eq(ramas.proyectoId, id));
    if (ramasRepo.length) {
      await tx.insert(ramas).values(
        ramasRepo.map((r) => ({
          proyectoId: id,
          nombre: r.nombre,
          autor: r.autor,
          archivos: r.archivos,
          ultimoCommit: new Date(r.ultimoCommit),
          sha: r.sha ?? null,
          pr: r.pr,
        })),
      );
    }
    if (revision.externos.length) {
      await tx
        .insert(edicionesExternas)
        .values(revision.externos.map((e) => ({ proyectoId: id, ...e })))
        .onConflictDoNothing();
    }
    await tx
      .update(proyectos)
      .set({
        ultimaSync: new Date(),
        config: hub.config,
        archivosInvalidos: hub.invalidos,
        hubSha: revision.cabeza ?? previo?.hubSha ?? null,
      })
      .where(eq(proyectos.id, id));
  });

  const items = hub.items.map((x) => x.item);
  const vinculadas = ramasRepo.filter((r) => itemDeRama(r, items, hub.config.clave) !== null).length;
  await db.insert(actividad).values({
    proyectoId: id,
    accion: "sync",
    descripcion: `Sincronización: ${vinculadas} ${vinculadas === 1 ? "rama vinculada" : "ramas vinculadas"}`,
    actor: ctx.actor.miembro,
    via: "sistema",
    sha: null,
  });
  return {
    items: items.length,
    decisiones: hub.decisiones.length,
    ramas: ramasRepo.length,
    vinculadas,
    invalidos: hub.invalidos,
    externas: revision.externos.length,
    ms: Date.now() - inicio,
  };
}
