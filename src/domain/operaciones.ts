/**
 * Operaciones puras sobre ítems y tareas (HU-04, HU-05). Reciben el estado
 * actual y devuelven el nuevo, o lanzan HubError con el código del contrato.
 * Los servicios las aplican dentro de RamaHub.actualizar (con reintentos).
 */
import { HubError } from "./errores";
import { estadoTarea } from "./estados";
import { normalizarRuta } from "./rutas";
import { CambiosItem, Item, TareaNueva, toolInputs, type Tarea } from "./schemas";
import type { z } from "zod";

function validarItem(item: Item): Item {
  const r = Item.safeParse(item);
  if (!r.success) {
    throw new HubError(
      "VALIDATION",
      r.error.issues.map((i) => (i.path.length ? `${i.path.join(".")}: ${i.message}` : i.message)).join("; "),
    );
  }
  return r.data;
}

function entrada<T extends z.ZodType>(schema: T, valor: unknown): z.infer<T> {
  const r = schema.safeParse(valor);
  if (!r.success) throw new HubError("VALIDATION", r.error.issues.map((i) => i.message).join("; "));
  return r.data;
}

const modulosLimpios = (modulos: readonly string[]) => [...new Set(modulos.map(normalizarRuta).filter(Boolean))];

/** Normaliza "./src/x/" → "src/x" antes de validar (lo escriben humanos y agentes). */
function conModulosNormalizados<T>(valor: T): T {
  if (typeof valor !== "object" || valor === null || !("modulos" in valor)) return valor;
  const m = (valor as { modulos: unknown }).modulos;
  if (!Array.isArray(m) || !m.every((x) => typeof x === "string")) return valor;
  return { ...valor, modulos: modulosLimpios(m) };
}

function tarea(item: Item, taskId: string): Tarea {
  const t = item.tareas.find((x) => x.id === taskId);
  if (!t) throw new HubError("NOT_FOUND", `${item.id} no tiene la tarea ${taskId}`);
  return t;
}

const conTarea = (item: Item, t: Tarea): Item => ({
  ...item,
  tareas: item.tareas.map((x) => (x.id === t.id ? t : x)),
});

export type CrearItem = z.input<(typeof toolInputs)["create_item"]> & {
  descripcion?: string;
  /** Solo desde la bandeja Sin vincular: la rama de la que nace el ítem. */
  ramas_vinculadas?: string[];
};

export function nuevoItem(id: string, input: CrearItem, actor: string): Item {
  const { descripcion = "", ramas_vinculadas = [], ...resto } = input;
  const i = entrada(toolInputs.create_item, conModulosNormalizados(resto));
  return validarItem({
    id,
    tipo: i.tipo,
    titulo: i.titulo.trim(),
    estado: "propuesta",
    owner: i.owner ?? actor,
    modulos: modulosLimpios(i.modulos),
    tareas: (i.tareas ?? []).map((t, n) => ({
      id: `T${n + 1}`,
      titulo: t.titulo.trim(),
      asignado: null,
      hecha: false,
      depende_de: t.depende_de ?? null,
    })),
    ramas_vinculadas: [...new Set(ramas_vinculadas.map((r) => r.trim()).filter(Boolean))],
    descripcion: descripcion.trim(),
  });
}

/** update_item: solo los campos de la lista blanca (CambiosItem es estricto). */
export function aplicarCambios(item: Item, cambios: unknown): Item {
  const c = entrada(CambiosItem, conModulosNormalizados(cambios));
  return validarItem({
    ...item,
    ...c,
    ...(c.titulo !== undefined ? { titulo: c.titulo.trim() } : {}),
    ...(c.modulos !== undefined ? { modulos: modulosLimpios(c.modulos) } : {}),
    ...(c.descripcion !== undefined ? { descripcion: c.descripcion.trim() } : {}),
  });
}

/** create_task: el ID es el siguiente T<n> (los números no se reutilizan dentro del ítem). */
export function agregarTarea(item: Item, input: unknown): { item: Item; taskId: string } {
  const t = entrada(TareaNueva, input);
  const max = Math.max(0, ...item.tareas.map((x) => Number(x.id.slice(1))));
  const taskId = `T${max + 1}`;
  const nueva: Tarea = {
    id: taskId,
    titulo: t.titulo.trim(),
    asignado: null,
    hecha: false,
    depende_de: t.depende_de ?? null,
  };
  return { item: validarItem({ ...item, tareas: [...item.tareas, nueva] }), taskId };
}

export function tomarTarea(item: Item, taskId: string, quien: string): Item {
  const t = tarea(item, taskId);
  if (t.asignado === quien) return item; // idempotente
  if (t.asignado) {
    throw new HubError("TASK_TAKEN", `${item.id}/${taskId} ya la tomó ${t.asignado}`, { asignado: t.asignado });
  }
  if (t.hecha) throw new HubError("TASK_TAKEN", `${item.id}/${taskId} ya está hecha`);
  if (estadoTarea(t, item.tareas) === "bloqueada") {
    throw new HubError("TASK_BLOCKED", `${item.id}/${taskId} depende de ${t.depende_de}, que no está hecha`, {
      depende_de: t.depende_de,
    });
  }
  return conTarea(item, { ...t, asignado: quien });
}

/** La libera quien la tomó o el owner del proyecto; si no, NOT_ALLOWED. */
export function liberarTarea(item: Item, taskId: string, quien: string, esOwnerProyecto: boolean): Item {
  const t = tarea(item, taskId);
  if (!t.asignado) return item;
  if (t.asignado !== quien && !esOwnerProyecto) {
    throw new HubError(
      "NOT_ALLOWED",
      `${item.id}/${taskId} la tomó ${t.asignado}: solo esa persona o el owner la liberan`,
    );
  }
  return conTarea(item, { ...t, asignado: null });
}

export function actualizarTarea(item: Item, input: unknown): Item {
  const c = entrada(toolInputs.update_task, input);
  const t = tarea(item, c.task_id);
  return validarItem(
    conTarea(item, {
      ...t,
      ...(c.titulo !== undefined ? { titulo: c.titulo.trim() } : {}),
      ...(c.hecha !== undefined ? { hecha: c.hecha } : {}),
      ...(c.depende_de !== undefined ? { depende_de: c.depende_de } : {}),
    }),
  );
}

/** HU-11: vincula una rama al ítem (lista explícita). Idempotente. */
export function vincularRama(item: Item, rama: string): Item {
  const nombre = rama.trim();
  if (!nombre) throw new HubError("VALIDATION", "Falta el nombre de la rama");
  if (item.ramas_vinculadas.includes(nombre)) return item;
  return validarItem({ ...item, ramas_vinculadas: [...item.ramas_vinculadas, nombre] });
}
