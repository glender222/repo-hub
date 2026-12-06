/**
 * HU-14 · Las 11 tools del MCP. Cada una llama al mismo servicio que la UI, con
 * el actor "via mcp". Los esquemas de entrada salen de los contratos (Zod → JSON Schema).
 */
import "server-only";
import { z } from "zod";
import { toolInputs, type NombreTool } from "@/domain/schemas";
import { checkOverlap, getItem, listItems } from "@/services/consultas";
import type { Contexto } from "@/services/contexto";
import { recordDecision } from "@/services/decisiones";
import { createItem, updateItem } from "@/services/items";
import { linkBranch } from "@/services/ramas";
import { claimTask, createTask, releaseTask, updateTask } from "@/services/tareas";
import { HubError } from "@/domain/errores";

type Tool = { descripcion: string; lectura: boolean; correr: (ctx: Contexto, input: unknown) => Promise<unknown> };

/** Valida con el contrato antes de llamar al servicio (VALIDATION con los problemas). */
function con<T>(nombre: NombreTool, f: (ctx: Contexto, input: T) => Promise<unknown>) {
  return async (ctx: Contexto, input: unknown) => {
    const r = toolInputs[nombre].safeParse(input ?? {});
    if (!r.success) {
      throw new HubError("VALIDATION", "Entrada inválida", {
        problemas: r.error.issues.map((i) => `${i.path.join(".") || "(raíz)"}: ${i.message}`),
      });
    }
    return f(ctx, r.data as T);
  };
}

/** Quita el sha de las escrituras: la salida es la del contrato. */
const sinSha = <T extends { sha?: string }>(r: T): Omit<T, "sha"> => {
  const { sha, ...resto } = r;
  void sha;
  return resto;
};

export const TOOLS: Record<NombreTool, Tool> = {
  list_items: {
    lectura: true,
    descripcion:
      "Lista los ítems del proyecto (sin los cancelados, salvo que pidas estado: cancelada) con sus tareas libres. Úsala para saber en qué se está trabajando.",
    correr: listItems,
  },
  get_item: {
    lectura: true,
    descripcion:
      "Detalle de un ítem: tareas (con estado libre/tomada/bloqueada/hecha), ramas vinculadas, decisiones y alertas de cruce, con su URL en GitHub. Cada tarea trae rama_sugerida: usa ese nombre al crear tu rama para que quede vinculada a la tarea.",
    correr: getItem,
  },
  check_overlap: {
    lectura: true,
    descripcion:
      "Antes de tocar archivos, consulta si caen en módulos de otro ítem activo. Pasa las rutas que vas a cambiar y, si trabajas en un ítem, su item_id (sus propios módulos no alertan). Devuelve los cruces con su motivo.",
    correr: checkOverlap,
  },
  create_item: {
    lectura: false,
    descripcion:
      "Crea un ítem (feature, bug, refactor o chore) con sus módulos y tareas. Devuelve el ID y los avisos si sus módulos ya están en otro ítem activo.",
    correr: con("create_item", async (ctx, i: Parameters<typeof createItem>[1]) => {
      const r = await createItem(ctx, i);
      return { id: r.id, avisos: r.avisos };
    }),
  },
  update_item: {
    lectura: false,
    descripcion:
      "Cambia título, tipo, estado, owner, módulos o descripción de un ítem. Las tareas y las ramas tienen sus propias tools.",
    correr: con("update_item", async (ctx, i: { id: string; cambios: unknown }) => ({
      id: (await updateItem(ctx, i)).id,
    })),
  },
  create_task: {
    lectura: false,
    descripcion: "Agrega una tarea a un ítem; depende_de la deja bloqueada hasta que esa otra esté hecha.",
    correr: con("create_task", async (ctx, i: Parameters<typeof createTask>[1]) => sinSha(await createTask(ctx, i))),
  },
  claim_task: {
    lectura: false,
    descripcion:
      "Toma una tarea libre a tu nombre antes de empezarla. Falla con TASK_TAKEN si es de otra persona y TASK_BLOCKED si su dependencia no está hecha.",
    correr: con("claim_task", async (ctx, i: Parameters<typeof claimTask>[1]) => sinSha(await claimTask(ctx, i))),
  },
  release_task: {
    lectura: false,
    descripcion: "Libera una tarea que tomaste (o cualquiera, si eres owner del proyecto).",
    correr: con("release_task", async (ctx, i: Parameters<typeof releaseTask>[1]) => sinSha(await releaseTask(ctx, i))),
  },
  update_task: {
    lectura: false,
    descripcion: "Marca una tarea como hecha (hecha: true) o reabierta, o cambia su título o dependencia.",
    correr: con("update_task", async (ctx, i: Parameters<typeof updateTask>[1]) => sinSha(await updateTask(ctx, i))),
  },
  record_decision: {
    lectura: false,
    descripcion:
      "Registra una decisión técnica del ítem (título, contexto y decisión) para que el equipo sepa por qué se hizo así.",
    correr: con("record_decision", async (ctx, i) => ({ id: (await recordDecision(ctx, i)).id })),
  },
  link_branch: {
    lectura: false,
    descripcion:
      "Vincula una rama a un ítem cuando su nombre no lleva el ID. ALREADY_LINKED si ya está vinculada a otro ítem.",
    correr: con("link_branch", async (ctx, i: { rama: string; item_id: string }) => sinSha(await linkBranch(ctx, i))),
  },
};

export function listaDeTools() {
  return (Object.keys(TOOLS) as NombreTool[]).map((name) => {
    const inputSchema: Record<string, unknown> = {
      ...(z.toJSONSchema(toolInputs[name], { io: "input" }) as Record<string, unknown>),
    };
    delete inputSchema.$schema;
    return {
      name,
      description: TOOLS[name].descripcion,
      inputSchema,
      annotations: { readOnlyHint: TOOLS[name].lectura },
    };
  });
}
