/**
 * Rutas y módulos (sin dependencias: se usa también en el cliente).
 */

/** Archivos de la rama hub. */
export const RUTAS = {
  config: "docs/hub/config.yml",
  items: "docs/hub/items",
  decisiones: "docs/hub/decisions",
  item: (id: string) => `docs/hub/items/${id}.md`,
  decision: (id: string) => `docs/hub/decisions/${id}.md`,
} as const;

/** Quita "./" inicial y barras sobrantes: "./src/x/" → "src/x". */
export function normalizarRuta(ruta: string): string {
  return ruta
    .trim()
    .replace(/^\.\/+/, "")
    .replace(/\/{2,}/g, "/")
    .replace(/^\/+|\/+$/g, "");
}

/**
 * Un archivo pertenece a un módulo si es igual a él o empieza con "<modulo>/".
 * Así, src/payments no incluye src/payments-legacy.
 */
export function perteneceAModulo(archivo: string, modulo: string): boolean {
  const a = normalizarRuta(archivo);
  const m = normalizarRuta(modulo);
  return a === m || a.startsWith(`${m}/`);
}

/** Dos módulos se solapan si uno contiene al otro (o son iguales). */
export function modulosSeSolapan(a: string, b: string): boolean {
  return perteneceAModulo(a, b) || perteneceAModulo(b, a);
}
