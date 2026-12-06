import { Clave } from "./schemas";

/** Clave sugerida a partir del nombre del repo: "pagos-app" → "PAG". */
export function claveSugerida(nombreRepo: string): string {
  const c = nombreRepo
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .replace(/^[0-9]+/, "")
    .slice(0, 3);
  return Clave.safeParse(c).success ? c : "HUB";
}

export const esClaveValida = (c: string) => Clave.safeParse(c).success;
