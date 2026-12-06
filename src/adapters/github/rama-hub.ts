/**
 * Lectura y escritura de la rama hub con la Contents API de GitHub.
 *
 * - Cada acción escribe un solo archivo: un commit por acción.
 * - Autor y committer: hub-bot. El actor real va en el trailer del mensaje.
 * - Control de versión por sha: si el archivo cambió entretanto, se relee y se
 *   reintenta (hasta 3 veces); si se agotan, CONFLICT.
 * - Crear es "solo si no existe": si el archivo ya está, se avisa con YaExiste.
 */
import type { Octokit } from "@octokit/rest";
import { HubError } from "@/domain/errores";
import { HUB_BOT, type Actor } from "@/domain/schemas";
import { estadoHttp, motivoGithub } from "../errores";
import { octokitCon } from "./cliente";

export const RAMA_HUB = "hub";
export const MAX_INTENTOS = 3;

export type Repo = { owner: string; repo: string };
export type Archivo = { ruta: string; contenido: string; sha: string };

/** El archivo que se quería crear ya existe (otra escritura llegó primero). */
export class YaExiste extends Error {
  constructor(public readonly ruta: string) {
    super(`${ruta} ya existe`);
  }
}

/** El sha no coincide (alguien escribió el archivo entretanto) o una regla de la rama no deja escribir. */
class ShaDesactualizado extends Error {}

export function mensajeCommit(accion: string, objetivo: string, actor: Actor): string {
  return `${accion} ${objetivo}\n\nActor: ${actor.miembro} via ${actor.via}`;
}

export class RamaHub {
  constructor(
    readonly octokit: Octokit,
    readonly repo: Repo,
    readonly rama: string = RAMA_HUB,
  ) {}

  static conToken(token: string, repo: Repo, rama?: string) {
    return new RamaHub(octokitCon(token), repo, rama);
  }

  async leer(ruta: string): Promise<Archivo | null> {
    try {
      const r = await this.octokit.repos.getContent({ ...this.repo, path: ruta, ref: this.rama });
      const d = r.data as { type?: string; sha: string; content?: string; encoding?: string };
      if (Array.isArray(r.data) || d.type !== "file") throw new HubError("VALIDATION", `${ruta} no es un archivo`);
      return { ruta, sha: d.sha, contenido: Buffer.from(d.content ?? "", "base64").toString("utf8") };
    } catch (e) {
      if (estadoHttp(e) === 404) return null;
      throw e;
    }
  }

  /** Archivos de una carpeta de la rama hub (vacío si la carpeta no existe). */
  async listar(carpeta: string): Promise<{ nombre: string; ruta: string; sha: string }[]> {
    try {
      const r = await this.octokit.repos.getContent({ ...this.repo, path: carpeta, ref: this.rama });
      if (!Array.isArray(r.data)) return [];
      return r.data.filter((x) => x.type === "file").map((x) => ({ nombre: x.name, ruta: x.path, sha: x.sha }));
    } catch (e) {
      if (estadoHttp(e) === 404) return [];
      throw e;
    }
  }

  /**
   * Escribe un archivo. Con `sha` actualiza (falla si cambió); sin `sha` crea
   * (falla con YaExiste si ya existe). Devuelve el sha del commit y del blob.
   */
  async escribir(p: { ruta: string; contenido: string; sha: string | null; mensaje: string }) {
    try {
      const r = await this.octokit.repos.createOrUpdateFileContents({
        ...this.repo,
        path: p.ruta,
        branch: this.rama,
        message: p.mensaje,
        content: Buffer.from(p.contenido, "utf8").toString("base64"),
        ...(p.sha ? { sha: p.sha } : {}),
        author: HUB_BOT,
        committer: HUB_BOT,
      });
      return { commit: r.data.commit.sha!, sha: r.data.content!.sha! };
    } catch (e) {
      const s = estadoHttp(e);
      if (s === 409) throw new ShaDesactualizado(motivoGithub(e) ?? undefined);
      // GitHub responde 422 "sha wasn't supplied" si se crea un archivo que ya existe,
      // y 422/409 si el sha que mandamos ya no es el actual.
      if (s === 422) throw p.sha ? new ShaDesactualizado(motivoGithub(e) ?? undefined) : new YaExiste(p.ruta);
      throw e;
    }
  }

  /**
   * Lee → transforma → escribe, con reintentos si el archivo cambió entretanto.
   * `transformar` recibe el contenido actual (o null si no existe) y devuelve el
   * nuevo contenido; puede lanzar HubError para cortar (NOT_FOUND, VALIDATION...).
   */
  async actualizar(ruta: string, mensaje: string, transformar: (actual: Archivo | null) => string | Promise<string>) {
    let motivo = "";
    for (let intento = 1; intento <= MAX_INTENTOS; intento++) {
      const actual = await this.leer(ruta);
      const contenido = await transformar(actual);
      try {
        return { ...(await this.escribir({ ruta, contenido, sha: actual?.sha ?? null, mensaje })), contenido };
      } catch (e) {
        if (!(e instanceof ShaDesactualizado || e instanceof YaExiste)) throw e;
        motivo = e.message;
      }
    }
    throw new HubError(
      "CONFLICT",
      `GitHub no aceptó el cambio en ${ruta} después de ${MAX_INTENTOS} intentos: ${motivo.replace(/\.?$/, ".")}`,
      { ruta },
    );
  }

  /** Archivos (ruta → blob y modo) de un commit. */
  private async arbol(commit: string) {
    const { data } = await this.octokit.git.getTree({ ...this.repo, tree_sha: commit, recursive: "1" });
    return new Map(data.tree.filter((e) => e.type === "blob").map((e) => [e.path, { sha: e.sha, mode: e.mode }]));
  }

  /**
   * Deshace un commit con otro commit de hub-bot (nunca reescribe la historia).
   * Trabaja con los blobs, así que todos sus archivos vuelven juntos. Si alguno
   * cambió después, CONFLICT. Devuelve null si ya estaba deshecho.
   */
  async revertir(sha: string, mensaje: string): Promise<string | null> {
    const { data: c } = await this.octokit.git.getCommit({ ...this.repo, commit_sha: sha });
    const padre = c.parents[0]?.sha;
    const despues = await this.arbol(sha);
    const antes = padre ? await this.arbol(padre) : new Map<string, { sha: string; mode: string }>();
    const tocados = [...new Set([...antes.keys(), ...despues.keys()])].filter(
      (r) => antes.get(r)?.sha !== despues.get(r)?.sha,
    );

    for (let intento = 1; intento <= MAX_INTENTOS; intento++) {
      const { data: ref } = await this.octokit.git.getRef({ ...this.repo, ref: `heads/${this.rama}` });
      const cabeza = ref.object.sha;
      const actual = await this.arbol(cabeza);
      const pendientes = tocados.filter((r) => actual.get(r)?.sha !== antes.get(r)?.sha);
      if (pendientes.length === 0) return null;
      const cambiados = pendientes.filter((r) => actual.get(r)?.sha !== despues.get(r)?.sha);
      if (cambiados.length > 0) {
        throw new HubError(
          "CONFLICT",
          `${cambiados.join(", ")} cambió después de ese commit; revierte primero lo más nuevo o acepta la edición`,
          { archivos: cambiados },
        );
      }
      const { data: base } = await this.octokit.git.getCommit({ ...this.repo, commit_sha: cabeza });
      const { data: tree } = await this.octokit.git.createTree({
        ...this.repo,
        base_tree: base.tree.sha,
        tree: pendientes.map((path) => {
          const a = antes.get(path);
          return {
            path,
            mode: (a ?? despues.get(path)!).mode as "100644",
            type: "blob" as const,
            sha: a?.sha ?? null, // null borra el archivo que ese commit había agregado
          };
        }),
      });
      const { data: nuevo } = await this.octokit.git.createCommit({
        ...this.repo,
        message: mensaje,
        tree: tree.sha,
        parents: [cabeza],
        author: HUB_BOT,
        committer: HUB_BOT,
      });
      try {
        await this.octokit.git.updateRef({ ...this.repo, ref: `heads/${this.rama}`, sha: nuevo.sha, force: false });
        return nuevo.sha;
      } catch (e) {
        if (estadoHttp(e) !== 422) throw e; // 422: la rama avanzó entretanto, se rehace sobre la cabeza nueva
      }
    }
    throw new HubError("CONFLICT", `La rama ${this.rama} cambió mientras se revertía; prueba de nuevo`);
  }

  /**
   * Crea un archivo nuevo con un ID correlativo, en modo "solo si no existe":
   * si el número ya está tomado, reintenta con el siguiente.
   */
  async crearConId(p: {
    primerNumero: number;
    ruta: (n: number) => string;
    generar: (n: number) => { contenido: string; mensaje: string };
    intentos?: number;
  }) {
    const intentos = p.intentos ?? 5;
    for (let i = 0, n = p.primerNumero; i < intentos; i++, n++) {
      const { contenido, mensaje } = p.generar(n);
      try {
        return { numero: n, contenido, ...(await this.escribir({ ruta: p.ruta(n), contenido, sha: null, mensaje })) };
      } catch (e) {
        if (!(e instanceof YaExiste)) throw e;
      }
    }
    throw new HubError("CONFLICT", `No se pudo reservar un ID nuevo tras ${intentos} intentos`);
  }
}

/** Siguiente número = máximo de los existentes + 1 (los cancelados nunca se borran, así que cuentan). */
export function siguienteNumero(nombresDeArchivo: readonly string[], prefijo: string): number {
  const re = new RegExp(`^${prefijo}-([1-9]\\d*)\\.md$`);
  let max = 0;
  for (const n of nombresDeArchivo) {
    const m = re.exec(n);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return max + 1;
}
