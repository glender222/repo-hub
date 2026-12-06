/**
 * Contexto de una acción: proyecto, rama hub (con el token del owner), actor y
 * equipo. Lo arman la UI (sesión) y, más adelante, el MCP (token del agente).
 * Firma de los servicios: (contexto, input) => resultado.
 */
import "server-only";
import { eq } from "drizzle-orm";
import { getDb } from "@/adapters/db/client";
import { actividad, membresias, miembros } from "@/adapters/db/schema";
import type { RamaHub } from "@/adapters/github/rama-hub";
import { HubError } from "@/domain/errores";
import { ArchivoInvalido, leerItem } from "@/domain/markdown";
import { RUTAS } from "@/domain/rutas";
import type { Actor, Item } from "@/domain/schemas";
import { proyectoDelMiembro, ramaHubDe } from "./lectura";

export type Contexto = {
  proyectoId: number;
  /** Miembro que actúa (humano o el dueño del token del agente). */
  miembroId: number;
  clave: string;
  hub: RamaHub;
  actor: Actor;
  esOwner: boolean;
};

export async function contextoDe(
  owner: string,
  repo: string,
  miembro: { id: number; handle: string },
  via: Actor["via"],
): Promise<Contexto> {
  const fila = await proyectoDelMiembro(owner, repo, miembro.id);
  if (!fila) throw new HubError("NOT_FOUND", `No perteneces a ${owner}/${repo}`);
  return {
    proyectoId: fila.p.id,
    miembroId: miembro.id,
    clave: fila.p.clave,
    hub: ramaHubDe(fila.p),
    actor: { miembro: miembro.handle, via },
    esOwner: fila.rol === "owner",
  };
}

/** Handles del equipo (para validar dueños de ítems). */
export async function handlesDelEquipo(proyectoId: number): Promise<string[]> {
  const filas = await getDb()
    .select({ handle: miembros.handle })
    .from(membresias)
    .innerJoin(miembros, eq(miembros.id, membresias.miembroId))
    .where(eq(membresias.proyectoId, proyectoId));
  return filas.map((f) => f.handle);
}

/** Lee un ítem de la rama hub o lanza NOT_FOUND. */
export async function itemOFallar(ctx: Contexto, id: string): Promise<{ item: Item; sha: string }> {
  const a = await ctx.hub.leer(RUTAS.item(id));
  if (!a) throw new HubError("NOT_FOUND", `No existe ${id}`);
  return { item: parsear(a.contenido, a.ruta), sha: a.sha };
}

export function parsear(contenido: string, ruta: string): Item {
  try {
    return leerItem(contenido, ruta);
  } catch (e) {
    if (e instanceof ArchivoInvalido) {
      throw new HubError("VALIDATION", `${ruta} no cumple el formato; corrígelo antes de editarlo`, {
        problemas: e.problemas,
      });
    }
    throw e;
  }
}

export async function registrarActividad(
  ctx: Contexto,
  e: { accion: string; descripcion: string; itemId?: string; tareaId?: string; decisionId?: string; sha: string },
) {
  await getDb()
    .insert(actividad)
    .values({
      proyectoId: ctx.proyectoId,
      itemId: e.itemId ?? null,
      tareaId: e.tareaId ?? null,
      decisionId: e.decisionId ?? null,
      accion: e.accion,
      descripcion: e.descripcion,
      actor: ctx.actor.miembro,
      via: ctx.actor.via,
      sha: e.sha.slice(0, 7),
    });
}
