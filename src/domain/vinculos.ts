/**
 * Vinculación de ramas, PRs y commits con sus ítems.
 *
 * - Por ID en el nombre: se compara completo, con límites y sin distinguir
 *   mayúsculas. "feat/pay-12-api" → PAY-12; "feat/pay-120" no es PAY-12.
 * - Por lista explícita: `ramas_vinculadas` del ítem (tiene prioridad).
 */
import type { Item } from "./schemas";

function escapar(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** IDs de ítem (en mayúsculas) que aparecen en un texto, con límites. */
export function idsEnTexto(texto: string, clave: string): string[] {
  const re = new RegExp(`(?<![A-Za-z0-9])${escapar(clave)}-([1-9]\\d*)(?![0-9])`, "gi");
  const ids: string[] = [];
  for (const m of texto.matchAll(re)) {
    const id = `${clave.toUpperCase()}-${m[1]}`;
    if (!ids.includes(id)) ids.push(id);
  }
  return ids;
}

/**
 * Ítem al que pertenece una rama, o null si no tiene.
 * 1. Lista explícita `ramas_vinculadas`.
 * 2. Primer ID del nombre de la rama que existe entre los ítems.
 * 3. Primer ID del título del PR que existe entre los ítems.
 */
export function itemDeRama(
  rama: { nombre: string; pr?: { titulo: string } | null },
  items: readonly Pick<Item, "id" | "ramas_vinculadas">[],
  clave: string,
): string | null {
  const explicito = items.find((i) => i.ramas_vinculadas.includes(rama.nombre));
  if (explicito) return explicito.id;
  const existentes = new Set(items.map((i) => i.id));
  for (const id of idsEnTexto(rama.nombre, clave)) if (existentes.has(id)) return id;
  if (rama.pr) for (const id of idsEnTexto(rama.pr.titulo, clave)) if (existentes.has(id)) return id;
  return null;
}
