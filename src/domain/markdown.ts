/**
 * Lectura y escritura de los archivos de la rama hub.
 *
 * - Ítem: frontmatter YAML con todos los campos salvo `descripcion`, que es el cuerpo.
 * - Decisión: frontmatter con id, item, titulo, autor y fecha; el cuerpo tiene
 *   las secciones "## Contexto" y "## Decisión".
 * - Config: YAML plano (`docs/hub/config.yml`).
 *
 * Todo pasa por los esquemas: un archivo que no los cumple no se lee ni se escribe.
 */
import { parse as parseYaml, stringify as stringifyYaml } from "yaml";
import { Config, Decision, Item } from "./schemas";

export const RUTAS = {
  config: "docs/hub/config.yml",
  items: "docs/hub/items",
  decisiones: "docs/hub/decisions",
  item: (id: string) => `docs/hub/items/${id}.md`,
  decision: (id: string) => `docs/hub/decisions/${id}.md`,
} as const;

export class ArchivoInvalido extends Error {
  constructor(
    public readonly ruta: string,
    public readonly problemas: string[],
  ) {
    super(`${ruta}: ${problemas.join("; ")}`);
    this.name = "ArchivoInvalido";
  }
}

const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/;

function separar(ruta: string, texto: string): { datos: unknown; cuerpo: string } {
  const m = FRONTMATTER.exec(texto);
  if (!m) throw new ArchivoInvalido(ruta, ["Falta el frontmatter YAML entre líneas ---"]);
  let datos: unknown;
  try {
    datos = parseYaml(m[1]!);
  } catch (e) {
    throw new ArchivoInvalido(ruta, [`YAML inválido: ${(e as Error).message}`]);
  }
  return { datos, cuerpo: m[2]!.replace(/^\r?\n/, "").replace(/\s+$/, "") };
}

function unir(datos: Record<string, unknown>, cuerpo: string): string {
  const yaml = stringifyYaml(datos, { lineWidth: 0 }).trimEnd();
  return `---\n${yaml}\n---\n${cuerpo ? `\n${cuerpo.trimEnd()}\n` : ""}`;
}

function problemas(error: { issues: { path: PropertyKey[]; message: string }[] }): string[] {
  return error.issues.map((i) => (i.path.length ? `${i.path.map(String).join(".")}: ${i.message}` : i.message));
}

// --- Ítem -------------------------------------------------------------------

export function leerItem(texto: string, ruta = "item.md"): Item {
  const { datos, cuerpo } = separar(ruta, texto);
  const r = Item.safeParse({ ...(datos as object), descripcion: cuerpo });
  if (!r.success) throw new ArchivoInvalido(ruta, problemas(r.error));
  return r.data;
}

export function escribirItem(item: Item): string {
  const v = Item.safeParse(item);
  if (!v.success) throw new ArchivoInvalido(RUTAS.item(item.id), problemas(v.error));
  const { descripcion, ...resto } = v.data;
  return unir(resto, descripcion);
}

export type Lineas = { desde: number; hasta: number };

/**
 * Líneas (desde 1) que ocupa cada tarea en el .md de su ítem, tal como lo escribe
 * Repo Hub. Si alguien edita el archivo a mano, coinciden otra vez al reescribirlo.
 */
export function lineasDeTareas(item: Item): Map<string, Lineas> {
  const texto = escribirItem(item).split("\n");
  const lineas = new Map<string, Lineas>();
  let actual: Lineas | undefined;
  for (let n = texto.indexOf("tareas:") + 1; texto[n]?.startsWith("  "); n++) {
    const id = /^ {2}- id: (\S+)$/.exec(texto[n]!)?.[1];
    if (id) lineas.set(id, (actual = { desde: n + 1, hasta: n + 1 }));
    else if (actual) actual.hasta = n + 1;
  }
  return lineas;
}

// --- Decisión ---------------------------------------------------------------

const SECCION = /^##\s+(Contexto|Decisi[oó]n)\s*$/gim;

export function leerDecision(texto: string, ruta = "decision.md"): Decision {
  const { datos, cuerpo } = separar(ruta, texto);
  const secciones: Record<string, string> = {};
  const marcas = [...cuerpo.matchAll(SECCION)];
  marcas.forEach((m, i) => {
    const desde = m.index! + m[0].length;
    const hasta = i + 1 < marcas.length ? marcas[i + 1]!.index! : cuerpo.length;
    const nombre = m[1]!.toLowerCase().startsWith("contexto") ? "contexto" : "decision";
    secciones[nombre] = cuerpo.slice(desde, hasta).trim();
  });
  const crudo = datos as Record<string, unknown>;
  // YAML convierte 2026-12-05 en string porque usamos el esquema core por defecto;
  // por si acaso, normalizamos fechas Date a AAAA-MM-DD.
  const fecha = crudo?.fecha instanceof Date ? crudo.fecha.toISOString().slice(0, 10) : crudo?.fecha;
  const r = Decision.safeParse({ ...crudo, fecha, ...secciones });
  if (!r.success) throw new ArchivoInvalido(ruta, problemas(r.error));
  return r.data;
}

export function escribirDecision(decision: Decision): string {
  const v = Decision.safeParse(decision);
  if (!v.success) throw new ArchivoInvalido(RUTAS.decision(decision.id), problemas(v.error));
  const { contexto, decision: texto, ...resto } = v.data;
  return unir(resto, `## Contexto\n\n${contexto}\n\n## Decisión\n\n${texto}`);
}

// --- Config -----------------------------------------------------------------

export function leerConfig(texto: string, ruta: string = RUTAS.config): Config {
  let datos: unknown;
  try {
    datos = parseYaml(texto);
  } catch (e) {
    throw new ArchivoInvalido(ruta, [`YAML inválido: ${(e as Error).message}`]);
  }
  const r = Config.safeParse(datos);
  if (!r.success) throw new ArchivoInvalido(ruta, problemas(r.error));
  return r.data;
}

export function escribirConfig(config: Config): string {
  const v = Config.safeParse(config);
  if (!v.success) throw new ArchivoInvalido(RUTAS.config, problemas(v.error));
  return stringifyYaml(v.data, { lineWidth: 0 });
}
