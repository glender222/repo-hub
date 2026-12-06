/** HU-05 · create_task, claim_task, release_task y update_task. */
import "server-only";
import { mensajeCommit } from "@/adapters/github/rama-hub";
import { HubError } from "@/domain/errores";
import { escribirItem, leerItem } from "@/domain/markdown";
import { RUTAS } from "@/domain/rutas";
import { actualizarTarea, agregarTarea, liberarTarea, tomarTarea } from "@/domain/operaciones";
import type { Item } from "@/domain/schemas";
import { parsear, registrarActividad, type Contexto } from "./contexto";
import { indexarItem } from "./sincronizacion";

/** Lee → aplica → escribe el ítem, con reintentos; NOT_FOUND si no existe. */
async function sobreItem(ctx: Contexto, itemId: string, objetivo: string, accion: string, f: (i: Item) => Item) {
  const r = await ctx.hub.actualizar(RUTAS.item(itemId), mensajeCommit(accion, objetivo, ctx.actor), (a) => {
    if (!a) throw new HubError("NOT_FOUND", `No existe ${itemId}`);
    return escribirItem(f(parsear(a.contenido, a.ruta)));
  });
  await indexarItem(ctx.proyectoId, leerItem(r.contenido), r.sha);
  return r;
}

export async function createTask(
  ctx: Contexto,
  input: { item_id: string; titulo: string; depende_de?: string | null },
) {
  let taskId = "";
  const r = await sobreItem(ctx, input.item_id, input.item_id, "create_task", (item) => {
    const res = agregarTarea(item, { titulo: input.titulo, depende_de: input.depende_de });
    taskId = res.taskId;
    return res.item;
  });
  await registrarActividad(ctx, {
    accion: "create_task",
    descripcion: `agregó ${taskId}`,
    itemId: input.item_id,
    tareaId: taskId,
    sha: r.commit,
  });
  return { task_id: taskId, sha: r.commit };
}

export async function claimTask(ctx: Contexto, input: { item_id: string; task_id: string }) {
  const objetivo = `${input.item_id}/${input.task_id}`;
  const r = await sobreItem(ctx, input.item_id, objetivo, "claim_task", (i) =>
    tomarTarea(i, input.task_id, ctx.actor.miembro),
  );
  await registrarActividad(ctx, {
    accion: "claim_task",
    descripcion: `tomó ${input.task_id}`,
    itemId: input.item_id,
    tareaId: input.task_id,
    sha: r.commit,
  });
  return { asignado: ctx.actor.miembro, sha: r.commit };
}

export async function releaseTask(ctx: Contexto, input: { item_id: string; task_id: string }) {
  const objetivo = `${input.item_id}/${input.task_id}`;
  const r = await sobreItem(ctx, input.item_id, objetivo, "release_task", (i) =>
    liberarTarea(i, input.task_id, ctx.actor.miembro, ctx.esOwner),
  );
  await registrarActividad(ctx, {
    accion: "release_task",
    descripcion: `liberó ${input.task_id}`,
    itemId: input.item_id,
    tareaId: input.task_id,
    sha: r.commit,
  });
  return { ok: true as const, sha: r.commit };
}

export async function updateTask(
  ctx: Contexto,
  input: { item_id: string; task_id: string; titulo?: string; hecha?: boolean; depende_de?: string | null },
) {
  const objetivo = `${input.item_id}/${input.task_id}`;
  const r = await sobreItem(ctx, input.item_id, objetivo, "update_task", (i) => actualizarTarea(i, input));
  const descripcion =
    input.hecha === true
      ? `completó ${input.task_id}`
      : input.hecha === false
        ? `reabrió ${input.task_id}`
        : `editó ${input.task_id}`;
  await registrarActividad(ctx, {
    accion: "update_task",
    descripcion,
    itemId: input.item_id,
    tareaId: input.task_id,
    sha: r.commit,
  });
  return { ok: true as const, sha: r.commit };
}
