/**
 * Modelo de lectura de un proyecto: lo que muestran las pantallas y lo que
 * devuelven list_items / get_item. Funciones puras: la misma vista sale de los
 * datos de la demo o del índice real (rama hub + ramas de GitHub).
 */
import { agruparPorRama, calcularCruces } from "./cruces";
import { coincideGlob } from "./modulos";
import { estadoTarea, participantes, resumenTareas, type EstadoTarea, type ResumenTareas } from "./estados";
import type { Config, Cruce, Decision, EstadoItem, Item, Via } from "./schemas";
import { itemDeRama } from "./vinculos";

export type Miembro = {
  handle: string;
  nombre: string;
  iniciales: string;
  rol: "owner" | "miembro";
  /** Agente conectado por MCP: id del token y producto ("Claude Code", "Cursor"). */
  agente: { id: string; producto: string } | null;
};

export type Rama = {
  nombre: string;
  autor: string;
  archivos: string[];
  ultimoCommit: string; // ISO
  pr: { numero: number; titulo: string; estado: "abierto" | "mergeado" | "cerrado" } | null;
};

export type Evento = {
  itemId: string | null;
  tareaId?: string | null;
  decisionId?: string | null;
  accion: string;
  descripcion: string;
  actor: string;
  via: Via | "sistema";
  sha: string | null;
  creada: string; // ISO
};

export type DatosProyecto = {
  nombre: string;
  repo: { owner: string; nombre: string };
  config: Config;
  miembros: Miembro[];
  items: Item[];
  decisiones: Decision[];
  ramas: Rama[];
  actividad: Evento[];
  ultimaSync: string | null;
  /** "Ahora" de referencia para fechas relativas (fijo en la demo y en los tests). */
  ahora: string;
};

export type RamaVinculada = Rama & { item: string | null };

export type TareaVista = Item["tareas"][number] & { estado: EstadoTarea; via: Via | null };

export type ItemResumen = {
  id: string;
  tipo: Item["tipo"];
  titulo: string;
  estado: EstadoItem;
  owner: string;
  resumen: ResumenTareas;
  participantes: string[];
  conAgente: boolean;
  ramas: number;
  conCruce: boolean;
};

export type AvisoCruce = ReturnType<typeof agruparPorRama>[number] & { autor: string | null };

export type Proyecto = {
  datos: DatosProyecto;
  ramas: RamaVinculada[];
  /** Ramas activas sin ítem (lo que va a la bandeja Sin vincular). */
  sinVincular: RamaVinculada[];
  cruces: Cruce[];
  avisos: AvisoCruce[];
  miembro: (handle: string) => Miembro;
};

const DIA = 24 * 60 * 60 * 1000;

export function iniciales(nombre: string): string {
  const partes = nombre.trim().split(/\s+/);
  return ((partes[0]?.[0] ?? "") + (partes[1]?.[0] ?? partes[0]?.[1] ?? "")).toUpperCase();
}

export function construirProyecto(datos: DatosProyecto): Proyecto {
  const { config, items } = datos;
  const ahora = Date.parse(datos.ahora);
  const ramaIgnorada = coincideGlob(config.ramas_ignoradas);

  const ramas: RamaVinculada[] = datos.ramas
    .filter((r) => r.nombre !== config.rama_base && r.nombre !== "hub" && !ramaIgnorada(r.nombre))
    .filter((r) => r.pr?.estado === "abierto" || ahora - Date.parse(r.ultimoCommit) <= config.dias_actividad * DIA)
    .map((r) => ({ ...r, item: itemDeRama(r, items, config.clave) }))
    .sort((a, b) => Date.parse(b.ultimoCommit) - Date.parse(a.ultimoCommit));

  const miembros = new Map(datos.miembros.map((m) => [m.handle, m]));
  const miembro = (handle: string): Miembro =>
    miembros.get(handle) ?? { handle, nombre: handle, iniciales: iniciales(handle), rol: "miembro", agente: null };

  const cruces = calcularCruces(
    ramas
      .filter((r) => r.pr?.estado !== "mergeado" && r.pr?.estado !== "cerrado")
      .map((r) => ({
        nombre: r.nombre,
        archivos: r.archivos,
        item: r.item,
        autor: miembro(r.autor).nombre,
      })),
    items,
    config,
  );
  const avisos = agruparPorRama(cruces).map((a) => ({
    ...a,
    autor: ramas.find((r) => r.nombre === a.rama)?.autor ?? null,
  }));

  return { datos, ramas, sinVincular: ramas.filter((r) => r.item === null), cruces, avisos, miembro };
}

/** Vía de la última acción sobre una tarea (para marcar en violeta lo hecho por agentes). */
function viaDeTarea(p: Proyecto, itemId: string, tareaId: string): Via | null {
  const ev = p.datos.actividad
    .filter((e) => e.itemId === itemId && e.tareaId === tareaId && e.via !== "sistema")
    .sort((a, b) => Date.parse(b.creada) - Date.parse(a.creada))[0];
  return ev ? (ev.via as Via) : null;
}

export function tareasVista(p: Proyecto, item: Item): TareaVista[] {
  return item.tareas.map((t) => ({ ...t, estado: estadoTarea(t, item.tareas), via: viaDeTarea(p, item.id, t.id) }));
}

export function resumirItem(p: Proyecto, item: Item): ItemResumen {
  return {
    id: item.id,
    tipo: item.tipo,
    titulo: item.titulo,
    estado: item.estado,
    owner: item.owner,
    resumen: resumenTareas(item),
    participantes: participantes(item),
    conAgente: tareasVista(p, item).some((t) => t.via === "mcp"),
    ramas: p.ramas.filter((r) => r.item === item.id).length,
    conCruce: p.cruces.some((c) => c.item_afectado === item.id),
  };
}

/** Orden natural de IDs: PAY-9 antes que PAY-10. */
export function compararIds(a: string, b: string): number {
  return Number(a.split("-")[1]) - Number(b.split("-")[1]);
}

export const COLUMNAS: { estado: EstadoItem; titulo: string }[] = [
  { estado: "propuesta", titulo: "Propuesta" },
  { estado: "en_curso", titulo: "En curso" },
  { estado: "en_review", titulo: "En review" },
  { estado: "hecha", titulo: "Hecha" },
];

/** Momento del último movimiento de un ítem (actividad o commit en sus ramas), en ms. */
function ultimoMovimiento(p: Proyecto, id: string): number {
  const fechas = [
    ...p.datos.actividad.filter((e) => e.itemId === id).map((e) => Date.parse(e.creada)),
    ...p.ramas.filter((r) => r.item === id).map((r) => Date.parse(r.ultimoCommit)),
  ];
  return fechas.length ? Math.max(...fechas) : 0;
}

export function tablero(p: Proyecto) {
  const resumenes = p.datos.items.map((i) => resumirItem(p, i));
  // Primero lo que tiene un cruce activo, después lo que se movió más recientemente.
  const ordenar = (xs: ItemResumen[]) =>
    xs.sort(
      (a, b) =>
        Number(b.conCruce) - Number(a.conCruce) ||
        ultimoMovimiento(p, b.id) - ultimoMovimiento(p, a.id) ||
        compararIds(a.id, b.id),
    );
  return {
    columnas: COLUMNAS.map((c) => ({ ...c, items: ordenar(resumenes.filter((r) => r.estado === c.estado)) })),
    canceladas: ordenar(resumenes.filter((r) => r.estado === "cancelada")),
  };
}

/** Lo que devuelve get_item: ítem + ramas + decisiones + alertas. Lo mismo ve la UI. */
export function detalleItem(p: Proyecto, id: string) {
  const item = p.datos.items.find((i) => i.id === id);
  if (!item) return null;
  return {
    item,
    tareas: tareasVista(p, item),
    ramas: p.ramas.filter((r) => r.item === id),
    decisiones: p.datos.decisiones
      .filter((d) => d.item === id)
      .map((d) => ({
        ...d,
        via:
          (p.datos.actividad.find((e) => e.decisionId === d.id && e.accion === "record_decision")?.via as
            Via | undefined) ?? null,
      })),
    alertas: p.cruces.filter((c) => c.item_afectado === id),
    avisos: p.avisos.filter((a) => a.items.includes(id)),
    actividad: p.datos.actividad
      .filter((e) => e.itemId === id)
      .sort((a, b) => Date.parse(b.creada) - Date.parse(a.creada)),
  };
}

/** Salida de get_item (contrato del MCP): sin campos de presentación. */
export function getItemSalida(p: Proyecto, id: string) {
  const d = detalleItem(p, id);
  if (!d) return null;
  return {
    ...d.item,
    // El agente ve el estado calculado (libre, tomada, bloqueada, hecha) además de lo guardado.
    tareas: d.tareas.map(({ id, titulo, asignado, hecha, depende_de, estado }) => ({
      id,
      titulo,
      asignado,
      hecha,
      depende_de,
      estado,
    })),
    ramas: d.ramas.map((r) => ({
      nombre: r.nombre,
      autor: r.autor,
      archivos: r.archivos.length,
      pr: r.pr ? { numero: r.pr.numero, estado: r.pr.estado } : null,
    })),
    decisiones: d.decisiones.map(({ id, titulo, autor, fecha }) => ({ id, titulo, autor, fecha })),
    alertas: d.alertas,
  };
}

/** "hace 3 h", "hace 12 días", relativo a `ahora`. */
export function haceCuanto(iso: string, ahora: string): string {
  const ms = Math.max(0, Date.parse(ahora) - Date.parse(iso));
  const min = Math.round(ms / 60000);
  if (min < 1) return "recién";
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? "hace 1 día" : `hace ${d} días`;
}

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** 2026-12-05 → "5 dic 2026" */
export function fechaCorta(aaaammdd: string): string {
  const [a, m, d] = aaaammdd.split("-").map(Number);
  return `${d} ${MESES[(m ?? 1) - 1]} ${a}`;
}

export function plural(n: number, uno: string, varios: string) {
  return `${n} ${n === 1 ? uno : varios}`;
}
