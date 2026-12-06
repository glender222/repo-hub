/**
 * HU-02: preparar un repo para Repo Hub.
 * - Rama `hub` huérfana (commit sin padres) con docs/hub/config.yml, hecha con la
 *   Git Data API. Si ya existe, se reutiliza tal cual (crear el proyecto es idempotente).
 * - Bloque de Repo Hub en AGENTS.md de la rama principal, entre marcadores.
 */
import type { Octokit } from "@octokit/rest";
import { bloqueAgentes, conBloque } from "@/domain/agents-md";
import { HubError } from "@/domain/errores";
import { escribirConfig, leerConfig, RUTAS } from "@/domain/markdown";
import { HUB_BOT, type Actor, type Config } from "@/domain/schemas";
import { mensajeCommit, RAMA_HUB, RamaHub, type Repo } from "./rama-hub";

function estado(e: unknown): number | undefined {
  return typeof e === "object" && e !== null && "status" in e ? Number((e as { status: unknown }).status) : undefined;
}

export type InfoRepo = { ramaPrincipal: string; puedeEscribir: boolean; privado: boolean };

export async function infoRepo(octokit: Octokit, repo: Repo): Promise<InfoRepo> {
  try {
    const { data } = await octokit.repos.get(repo);
    return {
      ramaPrincipal: data.default_branch,
      puedeEscribir: Boolean(data.permissions?.push || data.permissions?.admin),
      privado: data.private,
    };
  } catch (e) {
    if (estado(e) === 404) throw new HubError("NOT_FOUND", `No existe ${repo.owner}/${repo.repo} o no tienes acceso`);
    throw e;
  }
}

/** Crea la rama hub huérfana, o devuelve la config que ya tiene. */
export async function asegurarRamaHub(
  octokit: Octokit,
  repo: Repo,
  config: Config,
  actor: Actor,
): Promise<{ creada: boolean; config: Config }> {
  const hub = new RamaHub(octokit, repo);
  const existente = await hub.leer(RUTAS.config).catch((e) => {
    if (estado(e) === 404) return null;
    throw e;
  });
  if (existente) return { creada: false, config: leerConfig(existente.contenido) };

  const { data: blob } = await octokit.git.createBlob({
    ...repo,
    content: Buffer.from(escribirConfig(config), "utf8").toString("base64"),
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
    // Otra petición la creó entretanto: usamos la que quedó.
    if (estado(e) !== 422) throw e;
    const actual = await hub.leer(RUTAS.config);
    if (!actual) throw new HubError("CONFLICT", "La rama hub existe pero no tiene docs/hub/config.yml");
    return { creada: false, config: leerConfig(actual.contenido) };
  }
  return { creada: true, config };
}

export const RAMA_AGENTS_MD = "repo-hub/agents-md";

export type ResultadoAgentsMd =
  { modo: "sin_cambios" } | { modo: "commit" } | { modo: "pr"; url: string } | { modo: "fallo"; motivo: string };

/**
 * Inserta o actualiza el bloque de Repo Hub en AGENTS.md de la rama principal
 * (no escribe si ya está al día). Si la rama está protegida, abre un PR desde
 * `repo-hub/agents-md`. Nunca hace fallar la creación del proyecto.
 */
export async function asegurarAgentsMd(
  octokit: Octokit,
  repo: Repo,
  rama: string,
  p: { clave: string; urlMcp: string; actor: Actor },
): Promise<ResultadoAgentsMd> {
  const bloque = bloqueAgentes(p);
  const mensaje = mensajeCommit("setup_agents_md", p.clave, p.actor);
  const principal = new RamaHub(octokit, repo, rama);
  try {
    const actual = await principal.leer("AGENTS.md");
    if (actual && conBloque(actual.contenido, bloque) === actual.contenido) return { modo: "sin_cambios" };
    await principal.actualizar("AGENTS.md", mensaje, (a) => conBloque(a?.contenido ?? null, bloque));
    return { modo: "commit" };
  } catch (e) {
    if (e instanceof HubError && e.code !== "CONFLICT") throw e;
    try {
      return { modo: "pr", url: await abrirPrAgentsMd(octokit, repo, rama, bloque, mensaje) };
    } catch (e2) {
      return { modo: "fallo", motivo: e2 instanceof Error ? e2.message : String(e2) };
    }
  }
}

async function abrirPrAgentsMd(octokit: Octokit, repo: Repo, base: string, bloque: string, mensaje: string) {
  const { data: ref } = await octokit.git.getRef({ ...repo, ref: `heads/${base}` });
  try {
    await octokit.git.createRef({ ...repo, ref: `refs/heads/${RAMA_AGENTS_MD}`, sha: ref.object.sha });
  } catch (e) {
    if (estado(e) !== 422) throw e; // ya existía: se reutiliza
  }
  const rama = new RamaHub(octokit, repo, RAMA_AGENTS_MD);
  await rama.actualizar("AGENTS.md", mensaje, (a) => conBloque(a?.contenido ?? null, bloque));
  const abiertos = await octokit.pulls.list({ ...repo, head: `${repo.owner}:${RAMA_AGENTS_MD}`, state: "open" });
  if (abiertos.data[0]) return abiertos.data[0].html_url;
  const { data: pr } = await octokit.pulls.create({
    ...repo,
    head: RAMA_AGENTS_MD,
    base,
    title: "Repo Hub: instrucciones para agentes en AGENTS.md",
    body: "La rama principal está protegida, así que Repo Hub propone el bloque de AGENTS.md por PR. Solo agrega lo que está entre los marcadores `repo-hub:start` y `repo-hub:end`.",
  });
  return pr.html_url;
}
