/**
 * HU-08: ramas y PRs del repo con sus archivos cambiados respecto de la rama base.
 * Una fila por rama; si tiene PR, el PR va adentro. Un PR cuya rama ya se borró
 * (mergeado) también es una fila, con los archivos del PR. Las ramas sin historia en
 * común con la base (un gh-pages, por ejemplo) no se pueden comparar y se saltan. La
 * base, la principal y la hub no son ramas de trabajo, tampoco como origen de un PR.
 */
import type { Octokit } from "@octokit/rest";
import { HubError } from "@/domain/errores";
import type { Rama } from "@/domain/vista";
import { estadoHttp } from "../errores";
import { RAMA_HUB, type Repo } from "./rama-hub";

const DIA = 24 * 60 * 60 * 1000;

/** map con concurrencia limitada (la API de GitHub penaliza ráfagas grandes). */
export async function enParalelo<T, R>(items: readonly T[], limite: number, f: (x: T) => Promise<R>): Promise<R[]> {
  const salida: R[] = new Array(items.length);
  let siguiente = 0;
  await Promise.all(
    Array.from({ length: Math.min(limite, items.length) }, async () => {
      while (siguiente < items.length) {
        const i = siguiente++;
        salida[i] = await f(items[i]!);
      }
    }),
  );
  return salida;
}

type CommitGh = {
  sha: string;
  author: { login: string } | null;
  commit: { author: { name?: string; date?: string } | null; committer: { date?: string } | null };
};

/** Handle del autor: login de GitHub si el commit está asociado a una cuenta; si no, el nombre del commit. */
const autorDe = (c: CommitGh) => c.author?.login ?? c.commit.author?.name ?? "desconocido";
const fechaDe = (c: CommitGh) => c.commit.author?.date ?? c.commit.committer?.date ?? new Date(0).toISOString();

export type OpcionesLectura = { base: string; diasActividad: number; ahora?: Date };

export async function leerRamas(octokit: Octokit, repo: Repo, o: OpcionesLectura): Promise<Rama[]> {
  const ahora = (o.ahora ?? new Date()).getTime();
  const limite = ahora - o.diasActividad * DIA;

  const [{ data: info }, ramasGh, prsGh] = await Promise.all([
    octokit.repos.get(repo),
    octokit.paginate(octokit.repos.listBranches, { ...repo, per_page: 100 }),
    octokit.paginate(
      octokit.pulls.list,
      { ...repo, state: "all", sort: "updated", direction: "desc", per_page: 100 },
      (r, done) => {
        // Ordenados por actualización: al pasar el límite de actividad ya no hace falta seguir.
        const viejo = r.data.find((p) => p.state !== "open" && Date.parse(p.updated_at) < limite);
        if (viejo) done();
        return r.data;
      },
    ),
  ]);

  if (!ramasGh.some((b) => b.name === o.base)) {
    throw new HubError(
      "VALIDATION",
      `La rama base \`${o.base}\` no existe en \`${repo.owner}/${repo.repo}\`. El owner puede elegir otra en Ajustes.`,
    );
  }

  const noSonTrabajo = [o.base, info.default_branch, RAMA_HUB];
  const prs = prsGh.filter(
    (p) =>
      p.head.repo?.full_name === `${repo.owner}/${repo.repo}` &&
      !noSonTrabajo.includes(p.head.ref) &&
      (p.state === "open" || Date.parse(p.updated_at) >= limite),
  );
  const prDe = new Map<string, (typeof prs)[number]>();
  for (const p of prs) if (!prDe.has(p.head.ref)) prDe.set(p.head.ref, p); // el más reciente por rama

  const estadoPr = (p: (typeof prs)[number]) =>
    p.state === "open" ? ("abierto" as const) : p.merged_at ? ("mergeado" as const) : ("cerrado" as const);

  const archivosDePr = async (numero: number) =>
    (await octokit.paginate(octokit.pulls.listFiles, { ...repo, pull_number: numero, per_page: 100 })).map(
      (f) => f.filename,
    );

  const candidatas = ramasGh.filter((b) => !noSonTrabajo.includes(b.name));
  const desdeRamas = await enParalelo(candidatas, 8, async (b): Promise<Rama | null> => {
    const pr = prDe.get(b.name);
    const data = await octokit.repos
      .compareCommitsWithBasehead({ ...repo, basehead: `${o.base}...${b.name}`, per_page: 100 })
      .then(
        (r) => r.data,
        (e) => {
          if (estadoHttp(e) === 404) return null; // sin historia en común, o se borró entretanto
          throw e;
        },
      );
    if (!data) return null;
    const ultimo = (data.commits.at(-1) as CommitGh | undefined) ?? null;
    if (!ultimo && !pr) return null; // rama sin trabajo propio
    const fecha = ultimo ? fechaDe(ultimo) : pr!.updated_at;
    if (!pr && Date.parse(fecha) < limite) return null;
    return {
      nombre: b.name,
      autor: ultimo ? autorDe(ultimo) : (pr?.user?.login ?? "desconocido"),
      // Rama ya mergeada que no se borró: el compare sale vacío; los archivos están en el PR.
      archivos: ultimo ? (data.files ?? []).map((f) => f.filename) : await archivosDePr(pr!.number),
      ultimoCommit: fecha,
      sha: b.commit.sha,
      pr: pr ? { numero: pr.number, titulo: pr.title, estado: estadoPr(pr) } : null,
    };
  });

  const nombres = new Set(candidatas.map((b) => b.name));
  const huerfanos = [...prDe.values()].filter((p) => !nombres.has(p.head.ref));
  const desdePrs = await enParalelo(huerfanos, 8, async (p): Promise<Rama> => {
    return {
      nombre: p.head.ref,
      autor: p.user?.login ?? "desconocido",
      archivos: await archivosDePr(p.number),
      ultimoCommit: p.merged_at ?? p.closed_at ?? p.updated_at,
      pr: { numero: p.number, titulo: p.title, estado: estadoPr(p) },
    };
  });

  return [...desdeRamas.filter((r): r is Rama => r !== null), ...desdePrs];
}
