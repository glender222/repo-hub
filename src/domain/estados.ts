/**
 * Estados calculados de las tareas: libre, tomada, bloqueada y hecha.
 * No se guardan en la rama hub; se derivan de asignado, hecha y depende_de.
 */
import type { Item, Tarea } from "./schemas";

export type EstadoTarea = "libre" | "tomada" | "bloqueada" | "hecha";

/**
 * - hecha: marcada como hecha.
 * - bloqueada: su dependencia existe y no está hecha (aunque esté asignada).
 * - tomada: tiene asignado.
 * - libre: sin asignado y sin dependencia pendiente.
 */
export function estadoTarea(tarea: Tarea, tareas: readonly Tarea[]): EstadoTarea {
  if (tarea.hecha) return "hecha";
  if (tarea.depende_de) {
    const dep = tareas.find((t) => t.id === tarea.depende_de);
    if (dep && !dep.hecha) return "bloqueada";
  }
  return tarea.asignado ? "tomada" : "libre";
}

export type ResumenTareas = {
  total: number;
  hechas: number;
  libres: number;
  tomadas: number;
  bloqueadas: number;
};

export function resumenTareas(item: Pick<Item, "tareas">): ResumenTareas {
  const r: ResumenTareas = { total: item.tareas.length, hechas: 0, libres: 0, tomadas: 0, bloqueadas: 0 };
  for (const t of item.tareas) {
    const e = estadoTarea(t, item.tareas);
    if (e === "hecha") r.hechas++;
    else if (e === "libre") r.libres++;
    else if (e === "tomada") r.tomadas++;
    else r.bloqueadas++;
  }
  return r;
}

/** Personas con tareas en el ítem (asignados), en el orden en que aparecen. */
export function participantes(item: Pick<Item, "tareas">): string[] {
  const vistos: string[] = [];
  for (const t of item.tareas) if (t.asignado && !vistos.includes(t.asignado)) vistos.push(t.asignado);
  return vistos;
}
