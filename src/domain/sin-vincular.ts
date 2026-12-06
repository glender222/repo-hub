/**
 * HU-11 · Bandeja Sin vincular: qué módulos toca una rama, qué ítems existentes
 * comparten esos módulos y el borrador de ítem prellenado desde la rama (sin IA).
 * Funciones puras (cliente y servidor).
 */
import { normalizarRuta, perteneceAModulo } from "./rutas";
import type { Item, TipoItem } from "./schemas";

const ACTIVOS = ["propuesta", "en_curso", "en_review"];

/**
 * Módulos de una lista de archivos: la carpeta de dos niveles (src/checkout),
 * o la carpeta del archivo si está más arriba. Los archivos de la raíz no cuentan.
 */
export function modulosDeArchivos(archivos: readonly string[]): string[] {
  const modulos = new Set<string>();
  for (const a of archivos) {
    const partes = normalizarRuta(a).split("/");
    if (partes.length < 2) continue;
    modulos.add(partes.slice(0, Math.min(2, partes.length - 1)).join("/"));
  }
  return [...modulos].sort();
}

/**
 * Ítems activos que comparten módulos con los archivos de la rama, del que más
 * archivos toca al que menos. Es la sugerencia antes de crear un ítem nuevo.
 */
export function itemsQueComparten(archivos: readonly string[], items: readonly Item[]) {
  return items
    .filter((i) => ACTIVOS.includes(i.estado))
    .map((item) => {
      const modulos = item.modulos.filter((m) => archivos.some((a) => perteneceAModulo(a, m)));
      const tocados = archivos.filter((a) => modulos.some((m) => perteneceAModulo(a, m))).length;
      return { item, modulos, tocados };
    })
    .filter((x) => x.modulos.length > 0)
    .sort((a, b) => b.tocados - a.tocados || a.item.id.localeCompare(b.item.id, "es", { numeric: true }));
}

const PREFIJOS: [RegExp, TipoItem][] = [
  [/^(feat|feature)$/i, "feature"],
  [/^(fix|hotfix|bug|bugfix)$/i, "bug"],
  [/^refactor$/i, "refactor"],
  [/^(chore|docs|ci|build|deps)$/i, "chore"],
];

export type Borrador = {
  titulo: string;
  tipo: TipoItem;
  /** Prefijo que decidió el tipo ("hotfix/"), para explicarlo en la pantalla. */
  prefijo: string | null;
  modulos: string[];
  owner: string;
};

/** Borrador de ítem a partir de la rama (o del título de su PR, si tiene). */
export function borradorDesdeRama(
  rama: { nombre: string; autor: string; archivos: readonly string[]; pr: { titulo: string } | null },
  equipo: readonly string[],
  yo: string,
): Borrador {
  const [primero, ...resto] = rama.nombre.split("/");
  const tipoPrefijo = resto.length > 0 ? PREFIJOS.find(([re]) => re.test(primero!)) : undefined;
  const base = tipoPrefijo ? resto.join(" ") : rama.nombre;
  const desdeNombre = base
    .replace(/[-_/.]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const texto = rama.pr?.titulo.trim() || desdeNombre || rama.nombre;
  return {
    titulo: texto.charAt(0).toUpperCase() + texto.slice(1),
    tipo: tipoPrefijo?.[1] ?? "feature",
    prefijo: tipoPrefijo ? `${primero}/` : null,
    modulos: modulosDeArchivos(rama.archivos),
    owner: equipo.includes(rama.autor) ? rama.autor : yo,
  };
}
