/** URLs de GitHub de lo que muestra la app. Las usan las pantallas y get_item. */
import type { Lineas } from "./markdown";
import { RUTAS } from "./rutas";
import type { Rama } from "./vista";

/** Escapa cada tramo y conserva las barras. */
const segmentos = (ruta: string) => ruta.split("/").map(encodeURIComponent).join("/");

/** Formulario de GitHub para crear un repo, con los datos puestos: ahí se puede elegir una organización. */
export const urlCrearRepo = (r: { nombre: string; privado: boolean }) =>
  `https://github.com/new?name=${encodeURIComponent(r.nombre)}&visibility=${r.privado ? "private" : "public"}`;

export function enlacesGithub(r: { owner: string; nombre: string }) {
  const repo = `https://github.com/${segmentos(`${r.owner}/${r.nombre}`)}`;
  const pr = (numero: number) => `${repo}/pull/${numero}`;
  const arbol = (rama: string, carpeta?: string) => `${repo}/tree/${segmentos(carpeta ? `${rama}/${carpeta}` : rama)}`;
  /** Archivo de la rama hub, en texto plano: GitHub mostraría el frontmatter como una tabla. */
  const archivo = (ruta: string) => `${repo}/blob/hub/${segmentos(ruta)}?plain=1`;
  return {
    repo,
    pr,
    arbol,
    archivo,
    commit: (sha: string) => `${repo}/commit/${encodeURIComponent(sha)}`,
    /** La rama o, si ya se borró (PR cerrado y sin sha), su PR. */
    rama: (x: Pick<Rama, "nombre" | "sha" | "pr">) =>
      x.pr && x.pr.estado !== "abierto" && !x.sha ? pr(x.pr.numero) : arbol(x.nombre),
    item: (id: string) => archivo(RUTAS.item(id)),
    historialItem: (id: string) => `${repo}/commits/hub/${segmentos(RUTAS.item(id))}`,
    /** Las líneas de la tarea dentro del .md de su ítem. */
    tarea: (itemId: string, lineas?: Lineas) =>
      archivo(RUTAS.item(itemId)) + (lineas ? `#L${lineas.desde}-L${lineas.hasta}` : ""),
    decision: (id: string) => archivo(RUTAS.decision(id)),
    /** Archivo de otra rama que no es hub. */
    archivoEn: (rama: string, ruta: string) => `${repo}/blob/${segmentos(`${rama}/${ruta}`)}`,
    /** Editor web de GitHub: el archivo si existe o uno nuevo con ese nombre. */
    editar: (rama: string, ruta: string, existe: boolean) =>
      existe
        ? `${repo}/edit/${segmentos(`${rama}/${ruta}`)}`
        : `${repo}/new/${segmentos(rama)}?filename=${encodeURIComponent(ruta)}`,
  };
}

export type EnlacesGithub = ReturnType<typeof enlacesGithub>;
