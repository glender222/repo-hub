/**
 * Pertenencia de archivos a módulos y filtros por globs.
 */
import picomatch from "picomatch";
import { modulosSeSolapan, normalizarRuta, perteneceAModulo } from "./rutas";

export { modulosSeSolapan, normalizarRuta, perteneceAModulo };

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
