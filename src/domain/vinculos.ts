/**
 * Vinculación de ramas, PRs y commits con sus ítems.
 *
 * - Por ID en el nombre: se compara completo, con límites y sin distinguir
 *   mayúsculas. "feat/pay-12-api" → PAY-12; "feat/pay-120" no es PAY-12.
 * - Por lista explícita: `ramas_vinculadas` del ítem (tiene prioridad).
 * - Una rama es de una tarea si lleva su ID justo después del ID del ítem:
 *   "feat/PAY-12-T3-webhook". Nunca por la persona asignada.
 */
import type { Item, Tarea, TipoItem } from "./schemas";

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

/** ¿El texto nombra la tarea justo después de su ítem? "feat/PAY-12-T3-webhook", "PAY-12/T3: webhook" */
function nombraTarea(texto: string, itemId: string, tareaId: string): boolean {
  return new RegExp(`(?<![A-Za-z0-9])${itemId}[^A-Za-z0-9]+${tareaId}(?![A-Za-z0-9])`, "i").test(texto);
}

/**
 * Rama de una tarea: de las ramas de su ítem, la que lleva el ID de la tarea en el
 * nombre o en el título del PR. Si hay varias, la del commit más reciente.
 */
export function ramaDeTarea<
  R extends { nombre: string; item: string | null; ultimoCommit: string; pr: { titulo: string } | null },
>(itemId: string, tareaId: string, ramas: readonly R[]): R | null {
  const suyas = ramas.filter(
    (r) =>
      r.item === itemId &&
      (nombraTarea(r.nombre, itemId, tareaId) || (r.pr !== null && nombraTarea(r.pr.titulo, itemId, tareaId))),
  );
  return suyas.sort((a, b) => Date.parse(b.ultimoCommit) - Date.parse(a.ultimoCommit))[0] ?? null;
}

/** "Pantalla de confirmación" → "pantalla-de-confirmacion" */
export function slug(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

const PREFIJO: Record<TipoItem, string> = { feature: "feat", bug: "fix", refactor: "refactor", chore: "chore" };
const LARGO_SLUG = 40;

/**
 * Nombre de rama que `ramaDeTarea` reconoce al sincronizar:
 * PAY-11/T3 "Alertar tras 5 fallos seguidos" → feat/PAY-11-T3-alertar-tras-5-fallos-seguidos
 */
export function ramaSugerida(item: Pick<Item, "id" | "tipo">, tarea: Pick<Tarea, "id" | "titulo">): string {
  let final = slug(tarea.titulo);
  // Si es largo, se corta al final de una palabra.
  if (final.length > LARGO_SLUG) {
    final = final
      .slice(0, LARGO_SLUG + 1)
      .replace(/-[^-]*$/, "")
      .slice(0, LARGO_SLUG);
  }
  return `${PREFIJO[item.tipo]}/${item.id}-${tarea.id}${final && `-${final}`}`;
}
