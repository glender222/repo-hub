/** Lector mínimo del HTML que genera React, que siempre sale bien formado. */
export type Nodo = {
  etiqueta: string;
  atributos: Record<string, string>;
  hijos: (Nodo | string)[];
  padre: Nodo | null;
};

const VACIAS = new Set(["br", "hr", "img", "input", "link", "meta", "source", "wbr"]);
const ENTIDADES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#x27": "'", "#39": "'" };
const decodificar = (s: string) => s.replace(/&(#?\w+);/g, (todo, e: string) => ENTIDADES[e] ?? todo);

export function leerHtml(html: string): Nodo {
  const raiz: Nodo = { etiqueta: "#raiz", atributos: {}, hijos: [], padre: null };
  let actual = raiz;
  const limpio = html.replace(/<(script|style)\b[\s\S]*?<\/\1>|<!--[\s\S]*?-->|<!doctype[^>]*>/gi, "");
  for (const [, cierre, etiqueta, atributos, texto] of limpio.matchAll(/<(\/?)([a-zA-Z][\w-]*)([^>]*)>|([^<]+)/g)) {
    if (texto) {
      actual.hijos.push(decodificar(texto));
    } else if (cierre) {
      while (actual.padre && actual.etiqueta !== etiqueta) actual = actual.padre;
      actual = actual.padre ?? raiz;
    } else if (etiqueta) {
      const nodo: Nodo = { etiqueta, atributos: {}, hijos: [], padre: actual };
      for (const [, nombre, valor] of (atributos ?? "").matchAll(/([\w:-]+)(?:="([^"]*)")?/g)) {
        nodo.atributos[nombre!.toLowerCase()] = decodificar(valor ?? "");
      }
      actual.hijos.push(nodo);
      if (!VACIAS.has(etiqueta) && !atributos?.endsWith("/")) actual = nodo;
    }
  }
  return raiz;
}

/** Todos los elementos de adentro que cumplen la condición, en el orden de la página. */
export function buscar(n: Nodo, condicion: (n: Nodo) => boolean): Nodo[] {
  return n.hijos.flatMap((h) => (typeof h === "string" ? [] : [...(condicion(h) ? [h] : []), ...buscar(h, condicion)]));
}

/** El propio elemento o el más cercano de los que lo contienen que cumple la condición. */
export function dentroDe(n: Nodo | null, condicion: (n: Nodo) => boolean): Nodo | null {
  for (let x = n; x; x = x.padre) if (condicion(x)) return x;
  return null;
}

/** Texto visible. Los íconos son una fuente: su nombre no es texto. */
export function texto(n: Nodo): string {
  return n.hijos
    .map((h) => (typeof h === "string" ? h : tieneClase(h, "icono") ? "" : texto(h)))
    .join("")
    .replace(/\s+/g, " ");
}

export const tieneClase = (n: Nodo, clase: string) => (n.atributos.class ?? "").split(/\s+/).includes(clase);

export const icono = (nombre: string) => (n: Nodo) => tieneClase(n, "icono") && n.hijos.join("") === nombre;
