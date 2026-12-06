/**
 * HU-11 · Acciones de la bandeja Sin vincular: asignar una rama a un ítem,
 * crear un ítem desde la rama e ignorarla (ramas_ignoradas en config.yml).
 * Cada una es un commit en la rama hub.
 */
import "server-only";
import { mensajeCommit } from "@/adapters/github/rama-hub";
import { HubError } from "@/domain/errores";
import { escribirConfig, escribirItem, leerConfig, leerItem, RUTAS } from "@/domain/markdown";
import { vincularRama } from "@/domain/operaciones";
import { parsear, registrarActividad, type Contexto } from "./contexto";
import { createItem } from "./items";
import { indexarConfig, indexarItem } from "./sincronizacion";
import type { CrearItem } from "@/domain/operaciones";

export async function linkBranch(ctx: Contexto, input: { item_id: string; rama: string }) {
  const r = await ctx.hub.actualizar(
    RUTAS.item(input.item_id),
    mensajeCommit("link_branch", `${input.item_id} ${input.rama}`, ctx.actor),
    (a) => {
      if (!a) throw new HubError("NOT_FOUND", `No existe ${input.item_id}`);
      return escribirItem(vincularRama(parsear(a.contenido, a.ruta), input.rama));
    },
  );
  await indexarItem(ctx.proyectoId, leerItem(r.contenido), r.sha);
  await registrarActividad(ctx, {
    accion: "link_branch",
    descripcion: `vinculó ${input.rama} a ${input.item_id}`,
    itemId: input.item_id,
    sha: r.commit,
  });
  return { ok: true as const, sha: r.commit };
}

/** Crear un ítem desde la rama: un solo commit, con la rama ya vinculada. */
export async function createItemFromBranch(ctx: Contexto, input: CrearItem & { rama: string }) {
  const { rama, ...item } = input;
  if (!rama.trim()) throw new HubError("VALIDATION", "Falta el nombre de la rama");
  return createItem(ctx, { ...item, ramas_vinculadas: [rama] });
}

export async function ignoreBranch(ctx: Contexto, input: { rama: string }) {
  const rama = input.rama.trim();
  if (!rama) throw new HubError("VALIDATION", "Falta el nombre de la rama");
  const r = await ctx.hub.actualizar(RUTAS.config, mensajeCommit("ignore_branch", rama, ctx.actor), (a) => {
    const config = leerConfig(a?.contenido ?? `clave: ${ctx.clave}\n`);
    if (config.ramas_ignoradas.includes(rama)) return a!.contenido;
    return escribirConfig({ ...config, ramas_ignoradas: [...config.ramas_ignoradas, rama] });
  });
  await indexarConfig(ctx.proyectoId, leerConfig(r.contenido));
  await registrarActividad(ctx, { accion: "ignore_branch", descripcion: `ignoró la rama ${rama}`, sha: r.commit });
  return { ok: true as const, sha: r.commit };
}
