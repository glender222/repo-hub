/**
 * GitHub falso en memoria para los tests, con MSW: Contents API por rama, Git
 * Data API (blobs, trees, commits, refs) y GET del repo.
 * `interferir(ruta, n)` simula escrituras concurrentes: las próximas n escrituras
 * de esa ruta encuentran el archivo cambiado.
 * Los atajos `poner`, `contenido` y `archivos` trabajan sobre la rama hub.
 * Ramas de trabajo y PRs (HU-08): `ramaTrabajo(nombre, {...})` y `prTrabajo({...})`
 * alimentan GET /branches, /compare/base...rama, /pulls y /pulls/:n/files.
 * La rama hub lleva su historia (HU-20): `editarFuera(autor, {ruta: contenido | null})`
 * agrega un commit que no es de hub-bot, y PATCH /git/refs rechaza lo que no sea avance directo.
 * `permisos` (HU-17) responde a /collaborators/:handle/permission.
 * `cuenta` son los repos que ve el usuario (GET /user/repos, paginado).
 * HU-24: `principal` es la rama por defecto y `vacio` un repo sin commits, con las
 * respuestas reales de GitHub; `protegidas` son ramas con reglas y `huerfanas`, ramas
 * sin historia en común con la base.
 * HU-25: `creacionDeRepos(gh)` agrega POST /user/repos.
 */
import { createHash } from "node:crypto";
import { getResponse, http, HttpResponse, type PathParams } from "msw";

type Entrada = { contenido: string; sha: string };
export type Commit = {
  rama: string;
  ruta: string;
  mensaje: string;
  autor: { name: string; email: string };
  contenido: string;
  padres?: string[];
};

export type RamaTrabajo = { autor: string; archivos: string[]; fecha: string; sinCuenta?: boolean };
export type PrTrabajo = {
  numero: number;
  rama: string;
  titulo: string;
  autor: string;
  estado: "abierto" | "mergeado" | "cerrado";
  actualizado: string;
  archivos: string[];
  /** PR desde un fork (no cuenta como rama del repo). */
  fork?: boolean;
};

const shaDe = (s: string) => createHash("sha1").update(s).digest("hex");

export function githubFalso(
  owner = "glender222",
  repo = "pagos-app",
  { principal = "main", vacio = false }: { principal?: string; vacio?: boolean } = {},
) {
  const ramas = new Map<string, Map<string, Entrada>>(vacio ? [] : [[principal, new Map()]]);
  const commits: Commit[] = [];
  const interferencias = new Map<string, number>();
  const blobs = new Map<string, string>();
  const trees = new Map<string, { path: string; sha: string }[]>();
  const gitCommits = new Map<string, { tree: string; parents: string[]; message: string; author: Commit["autor"] }>();
  const protegidas = new Set<string>();
  const huerfanas = new Set<string>();
  const trabajo = new Map<string, RamaTrabajo>();
  const prsTrabajo: PrTrabajo[] = [];
  const permisos = new Map<string, string>([[owner, "admin"]]);
  type Foto = {
    sha: string;
    parents: string[];
    message: string;
    author: Commit["autor"];
    committer: Commit["autor"];
    archivos: Map<string, Entrada>;
  };
  const historia: Foto[] = []; // rama hub, del más viejo al más nuevo
  const fotos = new Map<string, Foto>();
  const arboles = new Map<string, Map<string, Entrada>>(); // trees creados con base_tree
  const contenidos = new Map<string, string>(); // sha de Entrada → contenido
  const registrar = (sha: string, message: string, author: Commit["autor"], committer = author) => {
    const previo = historia.at(-1);
    const f = {
      sha,
      message,
      author,
      committer,
      parents: previo ? [previo.sha] : [],
      archivos: new Map(ramas.get("hub")),
    };
    historia.push(f);
    fotos.set(sha, f);
  };
  const llamadas = { compare: 0, prFiles: 0 };
  const info = { name: repo, default_branch: principal, private: true, permissions: { push: true, admin: true } };
  const cuenta: { full_name: string; private?: boolean; archived?: boolean; permissions?: { push: boolean } }[] = [
    {
      full_name: `${owner}/${repo}`,
      get private() {
        return info.private;
      },
    },
  ];
  const raiz = `https://api.github.com/repos/${owner}/${repo}`;
  const ruta = (url: string) => decodeURIComponent(new URL(url).pathname.split("/contents/")[1] ?? "");
  const rama = (n: string) => ramas.get(n);
  /** En un repo sin commits, la Git Data API no funciona. */
  const sinCommits = () =>
    ramas.size === 0 ? HttpResponse.json({ message: "Git Repository is empty." }, { status: 409 }) : undefined;

  const poner = (r: string, contenido: string, en = "hub") => {
    if (!ramas.has(en)) ramas.set(en, new Map());
    const sha = shaDe(en + r + contenido);
    contenidos.set(sha, contenido);
    ramas.get(en)!.set(r, { contenido, sha });
  };

  const handlers = [
    http.get("https://api.github.com/user/repos", ({ request }) => {
      const url = new URL(request.url);
      const n = Number(url.searchParams.get("per_page") ?? 30);
      const pagina = Number(url.searchParams.get("page") ?? 1);
      url.searchParams.set("page", String(pagina + 1));
      return HttpResponse.json(
        cuenta.slice((pagina - 1) * n, pagina * n).map((r) => ({
          private: true,
          archived: false,
          permissions: { push: true, admin: true },
          pushed_at: "2026-12-06T10:00:00Z",
          ...r,
        })),
        // Octokit sabe que hay más páginas por este encabezado.
        { headers: pagina * n < cuenta.length ? { link: `<${url}>; rel="next"` } : {} },
      );
    }),

    http.get(raiz, () => HttpResponse.json({ owner: { login: owner }, ...info })),

    http.get(`${raiz}/contents/*`, ({ request }) => {
      const archivos = rama(new URL(request.url).searchParams.get("ref") ?? info.default_branch);
      if (ramas.size === 0) return HttpResponse.json({ message: "This repository is empty." }, { status: 404 });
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
        branch?: string;
        author: Commit["autor"];
      };
      const en = body.branch ?? info.default_branch;
      // El primer commit de un repo vacío crea la rama principal.
      if (ramas.size === 0 && !body.branch) ramas.set(en, new Map());
      const archivos = rama(en);
      if (!archivos) return HttpResponse.json({ message: "Branch not found" }, { status: 404 });
      if (protegidas.has(en)) {
        return HttpResponse.json({ message: "Changes must be made through a pull request." }, { status: 409 });
      }
      const clave = `${en}:${r}`;
      const pendientes = interferencias.get(clave) ?? 0;
      if (pendientes > 0) {
        // Otra escritura llega primero: el archivo cambia antes que la nuestra.
        interferencias.set(clave, pendientes - 1);
        poner(r, `${archivos.get(r)?.contenido ?? ""}\n<!-- otra escritura ${pendientes} -->`, en);
      }
      const actual = archivos.get(r);
      if (!body.sha && actual) {
        return HttpResponse.json({ message: 'Invalid request.\n\n"sha" wasn\'t supplied.' }, { status: 422 });
      }
      if (body.sha && actual?.sha !== body.sha) {
        return HttpResponse.json({ message: `${r} does not match ${body.sha}` }, { status: 409 });
      }
      const contenido = Buffer.from(body.content, "base64").toString("utf8");
      poner(r, contenido, en);
      commits.push({ rama: en, ruta: r, mensaje: body.message, autor: body.author, contenido });
      const commit = shaDe(`commit-${commits.length}`);
      if (en === "hub") registrar(commit, body.message, body.author);
      return HttpResponse.json({ content: { path: r, sha: archivos.get(r)!.sha }, commit: { sha: commit } });
    }),

    http.post(`${raiz}/git/blobs`, async ({ request }) => {
      if (sinCommits()) return sinCommits();
      const b = (await request.json()) as { content: string; encoding: string };
      const contenido = b.encoding === "base64" ? Buffer.from(b.content, "base64").toString("utf8") : b.content;
      const sha = shaDe(`blob ${contenido}`);
      blobs.set(sha, contenido);
      return HttpResponse.json({ sha }, { status: 201 });
    }),

    http.post(`${raiz}/git/trees`, async ({ request }) => {
      const b = (await request.json()) as { tree: { path: string; sha: string | null }[]; base_tree?: string };
      if (b.base_tree) {
        const archivos = new Map(fotos.get(b.base_tree.replace(/^t:/, ""))!.archivos);
        for (const e of b.tree) {
          if (e.sha === null) archivos.delete(e.path);
          else archivos.set(e.path, { sha: e.sha, contenido: contenidos.get(e.sha)! });
        }
        const sha = shaDe(`arbol ${arboles.size} ${JSON.stringify(b.tree)}`);
        arboles.set(sha, archivos);
        return HttpResponse.json({ sha }, { status: 201 });
      }
      const sha = shaDe(`tree ${JSON.stringify(b.tree)}`);
      trees.set(sha, b.tree as { path: string; sha: string }[]);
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
      const c = gitCommits.get(b.sha)!;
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
      if (nombre === "hub") registrar(b.sha, c.message, c.author);
      return HttpResponse.json({ ref: b.ref, object: { sha: b.sha } }, { status: 201 });
    }),

    http.get(`${raiz}/git/ref/*`, ({ request }) => {
      if (sinCommits()) return sinCommits();
      const nombre = decodeURIComponent(new URL(request.url).pathname.split("/git/ref/")[1]!).replace(/^heads\//, "");
      if (!ramas.has(nombre)) return HttpResponse.json({ message: "Not Found" }, { status: 404 });
      return HttpResponse.json({
        ref: `refs/heads/${nombre}`,
        object: { sha: (nombre === "hub" && historia.at(-1)?.sha) || `head:${nombre}` },
      });
    }),

    http.patch(`${raiz}/git/refs/*`, async ({ request }) => {
      const b = (await request.json()) as { sha: string; force?: boolean };
      const c = gitCommits.get(b.sha)!;
      if (b.force || c.parents[0] !== historia.at(-1)?.sha) {
        return HttpResponse.json({ message: "Update is not a fast forward" }, { status: 422 });
      }
      ramas.set("hub", new Map(arboles.get(c.tree)!));
      registrar(b.sha, c.message, c.author);
      return HttpResponse.json({ object: { sha: b.sha } });
    }),

    http.get(`${raiz}/git/commits/:sha`, ({ params }) => {
      const f = fotos.get(String(params.sha))!;
      return HttpResponse.json({ sha: f.sha, tree: { sha: `t:${f.sha}` }, parents: f.parents.map((sha) => ({ sha })) });
    }),

    http.get(`${raiz}/git/trees/:sha`, ({ params }) =>
      HttpResponse.json({
        tree: [...fotos.get(String(params.sha))!.archivos].map(([path, e]) => ({
          path,
          sha: e.sha,
          type: "blob",
          mode: "100644",
        })),
      }),
    ),

    http.get(`${raiz}/commits`, ({ request }) => {
      const q = new URL(request.url).searchParams;
      if (sinCommits()) return sinCommits();
      if (q.get("sha") !== "hub") return HttpResponse.json([]);
      const n = Number(q.get("per_page") ?? 30);
      const desde = (Number(q.get("page") ?? 1) - 1) * n;
      return HttpResponse.json(
        [...historia]
          .reverse()
          .slice(desde, desde + n)
          .map((f) => ({ sha: f.sha, commit: { message: f.message, author: f.author, committer: f.committer } })),
      );
    }),

    http.get(`${raiz}/commits/:sha`, ({ params }) => {
      const f = fotos.get(String(params.sha))!;
      const antes = fotos.get(f.parents[0] ?? "")?.archivos ?? new Map<string, Entrada>();
      const rutas = [...new Set([...antes.keys(), ...f.archivos.keys()])];
      return HttpResponse.json({
        sha: f.sha,
        author: { login: f.author.name },
        commit: { message: f.message, author: f.author, committer: f.committer },
        files: rutas.filter((r) => antes.get(r)?.sha !== f.archivos.get(r)?.sha).map((filename) => ({ filename })),
      });
    }),

    http.get(`${raiz}/collaborators/:handle/permission`, ({ params }) =>
      HttpResponse.json({ permission: permisos.get(String(params.handle)) ?? "none" }),
    ),

    http.get(`${raiz}/pulls`, () => {
      const orden = [...prsTrabajo].sort((a, b) => Date.parse(b.actualizado) - Date.parse(a.actualizado));
      return HttpResponse.json(
        orden.map((p) => ({
          number: p.numero,
          title: p.titulo,
          state: p.estado === "abierto" ? "open" : "closed",
          merged_at: p.estado === "mergeado" ? p.actualizado : null,
          closed_at: p.estado === "abierto" ? null : p.actualizado,
          updated_at: p.actualizado,
          user: { login: p.autor },
          head: { ref: p.rama, repo: { full_name: p.fork ? `otro/${repo}` : `${owner}/${repo}` } },
        })),
      );
    }),

    http.get(`${raiz}/pulls/:n/files`, ({ params }) => {
      llamadas.prFiles++;
      const p = prsTrabajo.find((x) => x.numero === Number(params.n));
      return HttpResponse.json((p?.archivos ?? []).map((filename) => ({ filename })));
    }),

    http.get(`${raiz}/branches`, () =>
      HttpResponse.json(
        [...new Set([...ramas.keys(), ...trabajo.keys()])].map((name) => ({
          name,
          protected: protegidas.has(name),
          commit: { sha: shaDe(`punta ${name}`) },
        })),
      ),
    ),

    http.get(`${raiz}/branches/*`, ({ request }) => {
      const name = decodeURIComponent(new URL(request.url).pathname.split("/branches/")[1]!);
      const existe = ramas.has(name) || trabajo.has(name);
      return existe ? HttpResponse.json({ name }) : HttpResponse.json({ message: "Branch not found" }, { status: 404 });
    }),

    http.get(`${raiz}/compare/*`, ({ request }) => {
      llamadas.compare++;
      const basehead = decodeURIComponent(new URL(request.url).pathname.split("/compare/")[1]!);
      const [base, nombre] = basehead.split("...") as [string, string];
      if (!ramas.has(base) && !trabajo.has(base)) return HttpResponse.json({ message: "Not Found" }, { status: 404 });
      if (huerfanas.has(nombre)) {
        return HttpResponse.json({ message: `No common ancestor between ${base} and ${nombre}.` }, { status: 404 });
      }
      const t = trabajo.get(nombre);
      if (!t) return HttpResponse.json({ commits: [], files: [] });
      return HttpResponse.json({
        commits: [
          {
            sha: shaDe(`c ${nombre}`),
            author: t.sinCuenta ? null : { login: t.autor },
            commit: { author: { name: t.autor, date: t.fecha }, committer: { date: t.fecha } },
          },
        ],
        files: t.archivos.map((filename) => ({ filename })),
      });
    }),
  ];

  /** Commit hecho fuera de Repo Hub (por ejemplo, desde la web de GitHub). */
  const editarFuera = (autor: string, cambios: Record<string, string | null>, mensaje = "Update a mano") => {
    for (const [r, contenido] of Object.entries(cambios)) {
      if (contenido === null) ramas.get("hub")!.delete(r);
      else poner(r, contenido);
    }
    const sha = shaDe(`fuera ${historia.length} ${mensaje}`);
    registrar(
      sha,
      mensaje,
      { name: autor, email: `${autor}@example.com` },
      { name: "GitHub", email: "noreply@github.com" },
    );
    return sha;
  };

  return {
    cuenta,
    historia,
    permisos,
    editarFuera,
    llamadas,
    ramaTrabajo: (nombre: string, r: RamaTrabajo) => trabajo.set(nombre, r),
    borrarRama: (nombre: string) => trabajo.delete(nombre),
    prTrabajo: (p: PrTrabajo) => prsTrabajo.push(p),
    protegidas,
    huerfanas,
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

type RepoFalso = ReturnType<typeof githubFalso>;

/**
 * Crear repos en la cuenta de `gh`. Quedan vacíos, como los deja GitHub, y responden
 * igual que los demás. Cualquier otro repo del mismo dueño no existe: va al final.
 */
export function creacionDeRepos(gh: RepoFalso, owner = "glender222") {
  const creados = new Map<string, RepoFalso>();
  const responder = async ({ request, params }: { request: Request; params: PathParams }) => {
    const repo = creados.get(String(params.repo));
    if (!repo) return HttpResponse.json({ message: "Not Found" }, { status: 404 });
    const respuesta = await getResponse(repo.handlers, request);
    if (!respuesta) throw new Error(`El GitHub falso no tiene ${request.method} ${request.url}`);
    return respuesta;
  };
  const handlers = [
    http.post("https://api.github.com/user/repos", async ({ request }) => {
      const b = (await request.json()) as { name: string; private?: boolean };
      if (gh.cuenta.some((r) => r.full_name.toLowerCase() === `${owner}/${b.name}`.toLowerCase())) {
        const error = { resource: "Repository", code: "custom", field: "name" };
        return HttpResponse.json(
          {
            message: "Repository creation failed.",
            errors: [{ ...error, message: "name already exists on this account" }],
          },
          { status: 422 },
        );
      }
      const nuevo = githubFalso(owner, b.name, { vacio: true });
      nuevo.info.private = b.private ?? false;
      creados.set(b.name, nuevo);
      gh.cuenta.unshift(...nuevo.cuenta);
      return HttpResponse.json({ owner: { login: owner }, ...nuevo.info }, { status: 201 });
    }),
    http.all(`https://api.github.com/repos/${owner}/:repo`, responder),
    http.all(`https://api.github.com/repos/${owner}/:repo/*`, responder),
  ];
  return { creados, handlers };
}
