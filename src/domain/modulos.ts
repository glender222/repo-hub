/**
 * Pertenencia de archivos a módulos y filtros por globs.
 */
import picomatch from "picomatch";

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

/** Módulos (de la lista) que tocan los archivos, sin repetir y en el orden de la lista. */
export function modulosTocados(archivos: readonly string[], modulos: readonly string[]): string[] {
  return modulos.filter((m) => archivos.some((a) => perteneceAModulo(a, m)));
}

/** Archivos que caen en algún módulo de la lista. */
export function archivosEn(archivos: readonly string[], modulos: readonly string[]): string[] {
  return archivos.filter((a) => modulos.some((m) => perteneceAModulo(a, m)));
}

/** Crea un filtro a partir de globs de picomatch (archivos_ignorados, ramas_ignoradas). */
export function coincideGlob(globs: readonly string[]): (valor: string) => boolean {
  if (globs.length === 0) return () => false;
  const m = picomatch([...globs], { dot: true });
  return (valor) => m(valor);
}

/** Dos módulos se solapan si uno contiene al otro (o son iguales). */
export function modulosSeSolapan(a: string, b: string): boolean {
  return perteneceAModulo(a, b) || perteneceAModulo(b, a);
}
