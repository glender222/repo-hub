/**
 * Preparar un repo para Repo Hub (HU-02, HU-24, HU-25).
 * - `infoRepo` lo revisa sin escribir nada; `crearRepo` crea uno vacío.
 * - Repo vacío: el primer commit es AGENTS.md (la Git Data API no funciona sin commits).
 * - Rama `hub` huérfana (commit sin padres) con docs/hub/config.yml, hecha con la
 *   Git Data API. Si ya existe, se reutiliza tal cual (crear el proyecto es idempotente).
 * - Bloque de Repo Hub en AGENTS.md de la rama base, entre marcadores. Si la rama está
 *   protegida no se escribe nada: se devuelve el bloque para pegarlo a mano.
 */
import type { Octokit } from "@octokit/rest";
import { bloqueAgentes, conBloque } from "@/domain/agents-md";
import { ramaDeAgents, type ResultadoAgents, type Revision } from "@/domain/conexion";
import { enlacesGithub } from "@/domain/enlaces";
import { HubError } from "@/domain/errores";
import { ArchivoInvalido, escribirConfig, leerConfig } from "@/domain/markdown";
import { RUTAS } from "@/domain/rutas";
import { HUB_BOT, type Actor, type Config } from "@/domain/schemas";
import { estadoHttp, explicar, motivoGithub } from "../errores";
import { mensajeCommit, RAMA_HUB, RamaHub, type Repo } from "./rama-hub";

const AGENTS_MD = "AGENTS.md";
const base64 = (texto: string) => Buffer.from(texto, "utf8").toString("base64");

export type InfoRepo = Omit<Revision, "proyecto">;

export async function infoRepo(octokit: Octokit, repo: Repo): Promise<InfoRepo> {
  const [{ data }, ramasGh] = await Promise.all([
    octokit.repos.get(repo),
    octokit.paginate(octokit.repos.listBranches, { ...repo, per_page: 100 }),
  ]).catch((e) => {
    if (estadoHttp(e) !== 404) throw e;
    throw new HubError("NOT_FOUND", `No existe \`${repo.owner}/${repo.repo}\` o no tienes acceso`);
  });
  const principal = data.default_branch;
  const posibles = ramasGh
    .filter((b) => b.name !== RAMA_HUB)
    .sort((a, b) => Number(b.name === principal) - Number(a.name === principal));
  const ramas = posibles.map((b) => b.name);
  const tieneHub = ramasGh.some((b) => b.name === RAMA_HUB);
  const config = tieneHub ? await configDeHub(octokit, repo) : null;
  const agents = config
    ? await new RamaHub(octokit, repo, ramaDeAgents({ principal, ramas }, config.rama_base)).leer(AGENTS_MD)
    : null;
  return {
    // Nombres canónicos de GitHub: respetan las mayúsculas y siguen un cambio de nombre.
    owner: data.owner.login,
    nombre: data.name,
    privado: data.private,
    puedeEscribir: Boolean(data.permissions?.push || data.permissions?.admin),
    principal,
    ramas,
    protegidas: posibles.filter((b) => b.protected).map((b) => b.name),
    hub: config ? { clave: config.clave, ramaBase: config.rama_base } : tieneHub ? "ajena" : null,
    agentsAlDia: Boolean(
      config && agents && conBloque(agents.contenido, bloqueAgentes(config.clave)) === agents.contenido,
    ),
  };
}

/** Config de la rama hub, o null si no tiene una válida (no existe o no es de Repo Hub). */
async function configDeHub(octokit: Octokit, repo: Repo): Promise<Config | null> {
  const a = await new RamaHub(octokit, repo).leer(RUTAS.config);
  try {
    return a && leerConfig(a.contenido);
  } catch (e) {
    if (e instanceof ArchivoInvalido) return null;
    throw e;
  }
}

/** Crea un repo vacío en la cuenta del token, o null si ya hay uno con ese nombre. */
export async function crearRepo(octokit: Octokit, r: { nombre: string; privado: boolean }): Promise<Repo | null> {
  try {
    const { data } = await octokit.repos.createForAuthenticatedUser({ name: r.nombre, private: r.privado });
    return { owner: data.owner.login, repo: data.name };
  } catch (e) {
    if (estadoHttp(e) === 422 && motivoGithub(e)?.includes("already exists")) return null;
    throw e;
  }
}

/** Primer commit de un repo vacío. Sin `branch`, GitHub crea su rama principal. */
export async function iniciarRepo(octokit: Octokit, repo: Repo, p: { clave: string; actor: Actor }) {
  await octokit.repos.createOrUpdateFileContents({
    ...repo,
    path: AGENTS_MD,
    message: mensajeCommit("setup_agents_md", p.clave, p.actor),
    content: base64(conBloque(null, bloqueAgentes(p.clave))),
    author: HUB_BOT,
    committer: HUB_BOT,
  });
}

/** Crea la rama hub huérfana, o devuelve la config que ya tiene. */
export async function asegurarRamaHub(
  octokit: Octokit,
  repo: Repo,
  config: Config,
  actor: Actor,
): Promise<{ creada: boolean; config: Config }> {
  const existente = await configDeHub(octokit, repo);
  if (existente) return { creada: false, config: existente };

  const { data: blob } = await octokit.git.createBlob({
    ...repo,
    content: base64(escribirConfig(config)),
    encoding: "base64",
  });
  const { data: tree } = await octokit.git.createTree({
    ...repo,
    tree: [{ path: RUTAS.config, mode: "100644", type: "blob", sha: blob.sha }],
  });
  const { data: commit } = await octokit.git.createCommit({
    ...repo,
    message: mensajeCommit("create_project", config.clave, actor),
    tree: tree.sha,
    parents: [],
    author: HUB_BOT,
    committer: HUB_BOT,
  });
  try {
    await octokit.git.createRef({ ...repo, ref: `refs/heads/${RAMA_HUB}`, sha: commit.sha });
  } catch (e) {
    // 422: otra petición la creó entretanto y usamos la que quedó, o una regla no deja crearla.
    const actual = estadoHttp(e) === 422 ? await configDeHub(octokit, repo) : null;
    if (!actual) throw e;
    return { creada: false, config: actual };
  }
  return { creada: true, config };
}

/**
 * Pone al día el bloque de Repo Hub en AGENTS.md de una rama, sin tocar el resto del
 * archivo. Nunca hace fallar la conexión: si no se puede escribir, queda para pegarlo a mano.
 */
export async function asegurarAgentsMd(
  octokit: Octokit,
  repo: Repo,
  p: { rama: string; protegida: boolean; clave: string; actor: Actor },
): Promise<ResultadoAgents> {
  const { rama } = p;
  const bloque = bloqueAgentes(p.clave);
  const archivos = new RamaHub(octokit, repo, rama);
  let existe = false;
  const manual = (motivo: string | null): ResultadoAgents => {
    const gh = enlacesGithub({ owner: repo.owner, nombre: repo.repo });
    return { modo: "manual", rama, motivo, bloque, url: gh.editar(rama, AGENTS_MD, existe) };
  };
  try {
    const actual = await archivos.leer(AGENTS_MD);
    existe = actual !== null;
    if (actual && conBloque(actual.contenido, bloque) === actual.contenido) return { modo: "al_dia", rama };
    if (p.protegida) return manual(null);
    await archivos.actualizar(AGENTS_MD, mensajeCommit("setup_agents_md", p.clave, p.actor), (a) =>
      conBloque(a?.contenido ?? null, bloque),
    );
    return { modo: "escrito", rama };
  } catch (e) {
    return manual(explicar(e));
  }
}
