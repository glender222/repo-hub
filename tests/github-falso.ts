/**
 * GitHub falso en memoria para los tests, con MSW: Contents API por rama, Git
 * Data API (blobs, trees, commits, refs) y GET del repo.
 * `interferir(ruta, n)` simula escrituras concurrentes: las próximas n escrituras
 * de esa ruta encuentran el archivo cambiado.
 * Los atajos `poner`, `contenido` y `archivos` trabajan sobre la rama hub.
 */
import { createHash } from "node:crypto";
import { http, HttpResponse } from "msw";

type Entrada = { contenido: string; sha: string };
export type Commit = {
  rama: string;
  ruta: string;
  mensaje: string;
  autor: { name: string; email: string };
  contenido: string;
  padres?: string[];
};

const shaDe = (s: string) => createHash("sha1").update(s).digest("hex");

export function githubFalso(owner = "glender222", repo = "pagos-app") {
  const ramas = new Map<string, Map<string, Entrada>>([["main", new Map()]]);
  const commits: Commit[] = [];
  const interferencias = new Map<string, number>();
  const blobs = new Map<string, string>();
  const trees = new Map<string, { path: string; sha: string }[]>();
  const gitCommits = new Map<string, { tree: string; parents: string[]; message: string; author: Commit["autor"] }>();
  const protegidas = new Set<string>();
  const prs: { number: number; head: string; base: string; title: string; html_url: string }[] = [];
  const info = { default_branch: "main", private: true, permissions: { push: true, admin: true } };
  const raiz = `https://api.github.com/repos/${owner}/${repo}`;
  const ruta = (url: string) => decodeURIComponent(new URL(url).pathname.split("/contents/")[1] ?? "");
  const rama = (n: string) => ramas.get(n);

  const poner = (r: string, contenido: string, en = "hub") => {
    if (!ramas.has(en)) ramas.set(en, new Map());
    ramas.get(en)!.set(r, { contenido, sha: shaDe(en + r + contenido) });
  };

  const handlers = [
    http.get(raiz, () => HttpResponse.json({ name: repo, owner: { login: owner }, ...info })),

    http.get(`${raiz}/contents/*`, ({ request }) => {
      const archivos = rama(new URL(request.url).searchParams.get("ref") ?? info.default_branch);
      if (!archivos) return HttpResponse.json({ message: "No commit found for the ref" }, { status: 404 });
      const r = ruta(request.url);
      const f = archivos.get(r);
      if (f) {
        return HttpResponse.json({
          type: "file",
          name: r.split("/").at(-1),
          path: r,
          sha: f.sha,
          encoding: "base64",
          content: Buffer.from(f.contenido).toString("base64"),
        });
      }
      const hijos = [...archivos.entries()].filter(
        ([k]) => k.startsWith(`${r}/`) && !k.slice(r.length + 1).includes("/"),
      );
      if (hijos.length > 0) {
        return HttpResponse.json(
          hijos.map(([k, v]) => ({ type: "file", name: k.split("/").at(-1), path: k, sha: v.sha })),
        );
      }
      return HttpResponse.json({ message: "Not Found" }, { status: 404 });
    }),

    http.put(`${raiz}/contents/*`, async ({ request }) => {
      const r = ruta(request.url);
      const body = (await request.json()) as {
        message: string;
        content: string;
        sha?: string;
        branch: string;
        author: Commit["autor"];
      };
      const archivos = rama(body.branch);
      if (!archivos) return HttpResponse.json({ message: "Branch not found" }, { status: 404 });
      if (protegidas.has(body.branch)) {
        return HttpResponse.json({ message: "Changes must be made through a pull request." }, { status: 409 });
      }
      const clave = `${body.branch}:${r}`;
      const pendientes = interferencias.get(clave) ?? 0;
      if (pendientes > 0) {
        // Otra escritura llega primero: el archivo cambia antes que la nuestra.
        interferencias.set(clave, pendientes - 1);
        poner(r, `${archivos.get(r)?.contenido ?? ""}\n<!-- otra escritura ${pendientes} -->`, body.branch);
      }
      const actual = archivos.get(r);
      if (!body.sha && actual) {
        return HttpResponse.json({ message: 'Invalid request.\n\n"sha" wasn\'t supplied.' }, { status: 422 });
      }
      if (body.sha && actual?.sha !== body.sha) {
        return HttpResponse.json({ message: `${r} does not match ${body.sha}` }, { status: 409 });
      }
      const contenido = Buffer.from(body.content, "base64").toString("utf8");
      poner(r, contenido, body.branch);
      commits.push({ rama: body.branch, ruta: r, mensaje: body.message, autor: body.author, contenido });
      return HttpResponse.json({
        content: { path: r, sha: archivos.get(r)!.sha },
        commit: { sha: shaDe(`commit-${commits.length}`) },
      });
    }),

    http.post(`${raiz}/git/blobs`, async ({ request }) => {
      const b = (await request.json()) as { content: string; encoding: string };
      const contenido = b.encoding === "base64" ? Buffer.from(b.content, "base64").toString("utf8") : b.content;
      const sha = shaDe(`blob ${contenido}`);
      blobs.set(sha, contenido);
      return HttpResponse.json({ sha }, { status: 201 });
    }),

    http.post(`${raiz}/git/trees`, async ({ request }) => {
      const b = (await request.json()) as { tree: { path: string; sha: string }[]; base_tree?: string };
      const sha = shaDe(`tree ${JSON.stringify(b.tree)}`);
      trees.set(sha, b.tree);
      return HttpResponse.json({ sha }, { status: 201 });
    }),

    http.post(`${raiz}/git/commits`, async ({ request }) => {
      const b = (await request.json()) as { tree: string; parents: string[]; message: string; author: Commit["autor"] };
      const sha = shaDe(`commit ${b.tree} ${b.message} ${gitCommits.size}`);
      gitCommits.set(sha, b);
      return HttpResponse.json({ sha }, { status: 201 });
    }),

    http.post(`${raiz}/git/refs`, async ({ request }) => {
      const b = (await request.json()) as { ref: string; sha: string };
      const nombre = b.ref.replace(/^refs\/heads\//, "");
      if (ramas.has(nombre)) return HttpResponse.json({ message: "Reference already exists" }, { status: 422 });
      const c = gitCommits.get(b.sha);
      if (!c) {
        // Rama desde la cabeza de otra (sha "head:<rama>"): copia sus archivos.
        const origen = ramas.get(b.sha.replace(/^head:/, ""))!;
        ramas.set(nombre, new Map(origen));
        return HttpResponse.json({ ref: b.ref, object: { sha: b.sha } }, { status: 201 });
      }
      for (const e of trees.get(c.tree)!) poner(e.path, blobs.get(e.sha)!, nombre);
      for (const e of trees.get(c.tree)!) {
        commits.push({
          rama: nombre,
          ruta: e.path,
          mensaje: c.message,
          autor: c.author,
          contenido: blobs.get(e.sha)!,
          padres: c.parents,
        });
      }
      return HttpResponse.json({ ref: b.ref, object: { sha: b.sha } }, { status: 201 });
    }),

    http.get(`${raiz}/git/ref/*`, ({ request }) => {
      const nombre = decodeURIComponent(new URL(request.url).pathname.split("/git/ref/")[1]!).replace(/^heads\//, "");
      if (!ramas.has(nombre)) return HttpResponse.json({ message: "Not Found" }, { status: 404 });
      return HttpResponse.json({ ref: `refs/heads/${nombre}`, object: { sha: `head:${nombre}` } });
    }),

    http.get(`${raiz}/pulls`, ({ request }) => {
      const head = new URL(request.url).searchParams.get("head")?.split(":")[1];
      return HttpResponse.json(prs.filter((p) => !head || p.head === head));
    }),

    http.post(`${raiz}/pulls`, async ({ request }) => {
      const b = (await request.json()) as { head: string; base: string; title: string };
      const pr = {
        number: prs.length + 1,
        ...b,
        html_url: `https://github.com/${owner}/${repo}/pull/${prs.length + 1}`,
      };
      prs.push(pr);
      return HttpResponse.json(pr, { status: 201 });
    }),
  ];

  return {
    protegidas,
    prs,
    handlers,
    ramas,
    info,
    commits,
    poner,
    get archivos() {
      return ramas.get("hub") ?? new Map<string, Entrada>();
    },
    interferir: (r: string, veces: number, en = "hub") => interferencias.set(`${en}:${r}`, veces),
    contenido: (r: string, en = "hub") => ramas.get(en)?.get(r)?.contenido,
  };
}
