"use server";

/**
 * Server actions de la UI (via: "ui"). Llaman a los mismos servicios que el MCP;
 * toda la validación vive ahí. Devuelven { error } en vez de lanzar, para
 * mostrarlo en la pantalla.
 */
import { revalidatePath } from "next/cache";
import { ErrorIA } from "@/adapters/openai/cliente";
import { auth } from "@/auth";
import { esHubError } from "@/domain/errores";
import { contextoDe, type Contexto } from "@/services/contexto";
import { descartarCruce } from "@/services/alertas";
import { aceptarExterna, revertirExterna } from "@/services/externas";
import { crearInvitacion } from "@/services/invitaciones";
import { generarOnboarding } from "@/services/onboarding";
import { cambiarPlan } from "@/services/planes";
import { recordDecision } from "@/services/decisiones";
import { sincronizar } from "@/services/sincronizacion";
import { createItem, updateItem } from "@/services/items";
import { createItemFromBranch, ignoreBranch, linkBranch, updateConfig } from "@/services/ramas";
import { crearTokenAgente, revocarToken } from "@/services/tokens";
import { claimTask, createTask, releaseTask, updateTask } from "@/services/tareas";

export type Resultado = { error: string | null; id?: string; avisos?: string[]; token?: string };

async function ejecutar(
  owner: string,
  repo: string,
  f: (ctx: Contexto) => Promise<Omit<Resultado, "error"> | void>,
): Promise<Resultado> {
  const sesion = await auth();
  if (!sesion?.user?.miembroId) return { error: "Tu sesión expiró. Vuelve a entrar con GitHub." };
  try {
    const ctx = await contextoDe(owner, repo, { id: sesion.user.miembroId, handle: sesion.user.handle }, "ui");
    const r = await f(ctx);
    revalidatePath(`/p/${owner}/${repo}`, "layout");
    return { error: null, ...(r ?? {}) };
  } catch (e) {
    if (esHubError(e) || e instanceof ErrorIA) return { error: e.message };
    console.error("acción de la UI", e);
    return { error: "GitHub no respondió como esperábamos. Prueba de nuevo en un momento." };
  }
}

export type DatosItem = {
  titulo: string;
  tipo: string;
  owner: string;
  modulos: string[];
  descripcion: string;
  tareas: { titulo: string; depende_de: string | null }[];
};

/** Crear (itemId null) o editar un ítem desde el modal. */
export async function guardarItem(owner: string, repo: string, itemId: string | null, d: DatosItem) {
  return ejecutar(owner, repo, async (ctx) => {
    if (itemId === null) {
      const r = await createItem(ctx, {
        titulo: d.titulo,
        tipo: d.tipo as never,
        owner: d.owner,
        modulos: d.modulos,
        descripcion: d.descripcion,
        tareas: d.tareas.filter((t) => t.titulo.trim()).map((t) => ({ titulo: t.titulo, depende_de: t.depende_de })),
      });
      return { id: r.id, avisos: r.avisos.map((a) => a.motivo) };
    }
    await updateItem(ctx, {
      id: itemId,
      cambios: { titulo: d.titulo, tipo: d.tipo, owner: d.owner, modulos: d.modulos, descripcion: d.descripcion },
    });
    return { id: itemId };
  });
}

export async function cambiarEstadoItem(owner: string, repo: string, itemId: string, estado: string) {
  return ejecutar(owner, repo, async (ctx) => {
    await updateItem(ctx, { id: itemId, cambios: { estado } });
  });
}

export async function accionTarea(
  owner: string,
  repo: string,
  op: "tomar" | "liberar" | "hecha" | "pendiente",
  itemId: string,
  taskId: string,
) {
  return ejecutar(owner, repo, async (ctx) => {
    const t = { item_id: itemId, task_id: taskId };
    if (op === "tomar") await claimTask(ctx, t);
    else if (op === "liberar") await releaseTask(ctx, t);
    else await updateTask(ctx, { ...t, hecha: op === "hecha" });
  });
}

export async function nuevaTarea(
  owner: string,
  repo: string,
  itemId: string,
  titulo: string,
  dependeDe: string | null,
) {
  return ejecutar(owner, repo, async (ctx) => {
    const r = await createTask(ctx, { item_id: itemId, titulo, depende_de: dependeDe });
    return { id: r.task_id };
  });
}

export async function nuevaDecision(
  owner: string,
  repo: string,
  itemId: string,
  d: { titulo: string; contexto: string; decision: string },
) {
  return ejecutar(owner, repo, async (ctx) => {
    const r = await recordDecision(ctx, { item_id: itemId, ...d });
    return { id: r.id };
  });
}

/** HU-08: botón Sincronizar. */
export async function sincronizarProyecto(owner: string, repo: string) {
  return ejecutar(owner, repo, async (ctx) => {
    const r = await sincronizar(ctx);
    const s = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
    return {
      avisos: [
        `${s(r.items, "ítem", "ítems")}, ${s(r.ramas, "rama", "ramas")} (${r.vinculadas} vinculadas) en ${(r.ms / 1000).toFixed(1)} s`,
      ],
    };
  });
}

/** HU-10: descartar una alerta de cruce (se recuerda por rama e ítem afectado). */
export async function descartarAlerta(owner: string, repo: string, rama: string, items: string[]) {
  return ejecutar(owner, repo, async (ctx) => {
    await descartarCruce(ctx, { rama, items });
  });
}

/** HU-11: asignar una rama sin ítem a un ítem existente. */
export async function asignarRama(owner: string, repo: string, rama: string, itemId: string) {
  return ejecutar(owner, repo, async (ctx) => {
    await linkBranch(ctx, { item_id: itemId, rama });
    return { id: itemId };
  });
}

/** HU-11: crear un ítem desde la rama (queda vinculada en el mismo commit). */
export async function crearDesdeRama(
  owner: string,
  repo: string,
  rama: string,
  d: Omit<DatosItem, "descripcion"> & { descripcion?: string },
) {
  return ejecutar(owner, repo, async (ctx) => {
    const r = await createItemFromBranch(ctx, {
      rama,
      titulo: d.titulo,
      tipo: d.tipo as never,
      owner: d.owner,
      modulos: d.modulos,
      descripcion: d.descripcion ?? "",
      tareas: d.tareas.filter((t) => t.titulo.trim()).map((t) => ({ titulo: t.titulo, depende_de: t.depende_de })),
    });
    return { id: r.id };
  });
}

/** HU-11: ignorar la rama (se agrega a ramas_ignoradas con un commit). */
export async function ignorarRama(owner: string, repo: string, rama: string) {
  return ejecutar(owner, repo, async (ctx) => {
    await ignoreBranch(ctx, { rama });
  });
}

/** HU-13: crear un token para mi agente (se devuelve una sola vez). */
export async function crearToken(owner: string, repo: string, producto: string) {
  return ejecutar(owner, repo, async (ctx) => {
    const r = await crearTokenAgente(ctx, { producto });
    return { id: String(r.id), token: r.token };
  });
}

/** HU-13: revocar un token propio. */
export async function revocarTokenAgente(owner: string, repo: string, id: number) {
  return ejecutar(owner, repo, async (ctx) => {
    await revocarToken(ctx, id);
  });
}

/** Ajustes · Sincronización (commit en docs/hub/config.yml). */
export async function guardarConfig(
  owner: string,
  repo: string,
  c: { ramas_ignoradas: string[]; archivos_ignorados: string[]; dias_actividad: number },
) {
  return ejecutar(owner, repo, async (ctx) => {
    await updateConfig(ctx, c);
  });
}

/** HU-16: generar (o regenerar) el resumen con IA. */
export async function regenerarOnboarding(owner: string, repo: string) {
  return ejecutar(owner, repo, async (ctx) => {
    await generarOnboarding(ctx);
  });
}

/** HU-17: link de invitación nuevo (reemplaza al anterior). El token se devuelve una sola vez. */
export async function invitar(owner: string, repo: string) {
  return ejecutar(owner, repo, async (ctx) => {
    const { token } = await crearInvitacion(ctx);
    return { token };
  });
}

/** HU-18: cambiar de plan (cobro simulado). */
export async function elegirPlan(owner: string, repo: string, plan: "gratis" | "team") {
  return ejecutar(owner, repo, async (ctx) => {
    await cambiarPlan(ctx, plan === "team" ? "team" : "gratis");
  });
}

/** HU-20: aceptar o revertir un commit ajeno a hub-bot en la rama hub. */
export async function resolverExterna(owner: string, repo: string, sha: string, accion: "aceptar" | "revertir") {
  return ejecutar(owner, repo, async (ctx) => {
    if (accion === "aceptar") await aceptarExterna(ctx, sha);
    else await revertirExterna(ctx, sha);
  });
}
