/**
 * HU-20 · Ediciones externas: commits en la rama hub que no hizo hub-bot. La
 * sincronización los detecta desde el último commit revisado; el owner los
 * acepta (si los archivos cumplen el esquema) o los revierte con un commit.
 */
import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { getDb } from "@/adapters/db/client";
import { edicionesExternas } from "@/adapters/db/schema";
import { enParalelo } from "@/adapters/github/repo";
import { mensajeCommit, type RamaHub } from "@/adapters/github/rama-hub";
import { HubError } from "@/domain/errores";
import { ArchivoInvalido, leerConfig, leerDecision, leerItem } from "@/domain/markdown";
import { RUTAS } from "@/domain/rutas";
import { HUB_BOT } from "@/domain/schemas";
import { registrarActividad, type Contexto } from "./contexto";
import { sincronizar } from "./sincronizacion";

const MAX_PAGINAS = 5;

export type CommitExterno = { sha: string; autor: string; mensaje: string; archivos: string[]; fecha: Date };

/**
 * Cabeza de la rama hub y commits ajenos a hub-bot desde `desde`. Sin `desde`
 * (proyecto recién conectado) la historia previa es el punto de partida.
 */
export async function revisarRamaHub(hub: RamaHub, desde: string | null) {
  const nuevos: { sha: string; externo: boolean }[] = [];
  let cabeza: string | null = null;
  buscar: for (let page = 1; page <= MAX_PAGINAS; page++) {
    const { data } = await hub.octokit.repos.listCommits({ ...hub.repo, sha: hub.rama, per_page: 100, page });
    cabeza ??= data[0]?.sha ?? null;
    if (!desde) break;
    for (const c of data) {
      if (c.sha === desde) break buscar;
      const deBot = c.commit.author?.email === HUB_BOT.email && c.commit.committer?.email === HUB_BOT.email;
      nuevos.push({ sha: c.sha, externo: !deBot });
    }
    if (data.length < 100) break;
  }
  const externos = await enParalelo(
    nuevos.filter((c) => c.externo),
    4,
    async ({ sha }): Promise<CommitExterno> => {
      const { data: c } = await hub.octokit.repos.getCommit({ ...hub.repo, ref: sha });
      return {
        sha,
        autor: c.author?.login ?? c.commit.author?.name ?? "desconocido",
        mensaje: c.commit.message.split("\n")[0]!.slice(0, 200),
        archivos: (c.files ?? []).map((f) => f.filename),
        fecha: new Date(c.commit.committer?.date ?? c.commit.author?.date ?? Date.now()),
      };
    },
  );
  return { cabeza, externos };
}

export async function externasAbiertas(proyectoId: number) {
  return getDb()
    .select()
    .from(edicionesExternas)
    .where(and(eq(edicionesExternas.proyectoId, proyectoId), eq(edicionesExternas.estado, "abierta")))
    .orderBy(asc(edicionesExternas.fecha));
}

async function abiertaOFallar(ctx: Contexto, sha: string) {
  if (!ctx.esOwner) throw new HubError("NOT_ALLOWED", "Solo el owner del proyecto puede resolver una edición externa");
  const e = (await externasAbiertas(ctx.proyectoId)).find((x) => x.sha === sha);
  if (!e) throw new HubError("NOT_FOUND", "Esa alerta no existe o ya está resuelta");
  return e;
}

async function resolver(ctx: Contexto, sha: string, estado: "aceptada" | "revertida") {
  await getDb()
    .update(edicionesExternas)
    .set({ estado, resueltaPor: ctx.miembroId, resuelta: new Date() })
    .where(and(eq(edicionesExternas.proyectoId, ctx.proyectoId), eq(edicionesExternas.sha, sha)));
}

const itemDe = (archivos: string[]) =>
  archivos.map((a) => /^docs\/hub\/items\/([A-Z0-9]+-\d+)\.md$/.exec(a)?.[1]).find(Boolean);

/** Lector del esquema que le toca a cada ruta de la rama hub (null: la app no usa ese archivo). */
function lectorDe(ruta: string): ((texto: string, ruta: string) => unknown) | null {
  if (ruta === RUTAS.config) return leerConfig;
  if (!ruta.endsWith(".md")) return null;
  if (ruta.startsWith(`${RUTAS.items}/`)) return leerItem;
  if (ruta.startsWith(`${RUTAS.decisiones}/`)) return leerDecision;
  return null;
}

export async function aceptarExterna(ctx: Contexto, sha: string) {
  const e = await abiertaOFallar(ctx, sha);
  for (const ruta of e.archivos) {
    const leer = lectorDe(ruta);
    const archivo = leer && (await ctx.hub.leer(ruta));
    if (!leer || !archivo) continue;
    try {
      leer(archivo.contenido, ruta);
    } catch (err) {
      if (!(err instanceof ArchivoInvalido)) throw err;
      throw new HubError("VALIDATION", `${ruta} no cumple el formato: corrígelo en la rama hub o revierte el commit`, {
        problemas: err.problemas,
      });
    }
  }
  await resolver(ctx, sha, "aceptada");
  await registrarActividad(ctx, {
    accion: "accept_external",
    descripcion: `aceptó la edición externa de ${e.autor}`,
    itemId: itemDe(e.archivos),
    sha,
  });
}

export async function revertirExterna(ctx: Contexto, sha: string) {
  const e = await abiertaOFallar(ctx, sha);
  const commit = await ctx.hub.revertir(sha, mensajeCommit("revert_external", sha.slice(0, 7), ctx.actor));
  await resolver(ctx, sha, "revertida");
  await registrarActividad(ctx, {
    accion: "revert_external",
    descripcion: `revirtió la edición externa de ${e.autor}`,
    itemId: itemDe(e.archivos),
    sha: commit ?? sha,
  });
  await sincronizar(ctx);
}
