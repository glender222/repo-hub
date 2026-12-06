/**
 * HU-15 · Siembra el repo demo (glender222/pagos-app) con la historia de la demo.
 *
 *   GITHUB_TOKEN=$(gh auth token) pnpm tsx scripts/sembrar-demo.mts glender222/pagos-app
 *
 * - main: un esqueleto mínimo de la app de pagos.
 * - Ramas y PRs con los mismos nombres que la demo. Los commits son de la cuenta
 *   dueña del token y con la fecha en que se corre (no se inventan autores ni fechas).
 * - hub: PAY-8 a PAY-14, DEC-2, DEC-3 y config.yml, con el escritor de la app.
 *   Los ítems y decisiones que no son de la demo se borran (quedan en el historial).
 *
 * Es idempotente: lo que ya existe no se vuelve a crear. Nunca fuerza un push.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { octokitCon } from "../src/adapters/github/cliente";
import { RamaHub } from "../src/adapters/github/rama-hub";
import { HUB_BOT } from "../src/domain/schemas";

const token = process.env.GITHUB_TOKEN;
const [owner, nombre] = (process.argv[2] ?? "").split("/");
if (!token || !owner || !nombre) {
  console.error("Uso: GITHUB_TOKEN=… tsx scripts/sembrar-demo.mts dueño/repo");
  process.exit(1);
}
const repo = { owner, repo: nombre };
const gh = octokitCon(token);
const FIXTURES = join(import.meta.dirname, "../src/demo/hub");

const fn = (n: string, cuerpo: string) => `export function ${n} {\n  ${cuerpo}\n}\n`;

const BASE: Record<string, string> = {
  "package.json": '{\n  "name": "pagos-app",\n  "private": true,\n  "type": "module"\n}\n',
  "src/payments/index.ts": 'export const metodos = ["tarjeta"];\n',
  "src/checkout/total.ts": fn(
    "total(lineas: { precio: number; cantidad: number }[])",
    "return lineas.reduce((s, l) => s + l.precio * l.cantidad, 0);",
  ),
  "src/webhooks/cola.ts": "export const cola: { url: string; intentos: number }[] = [];\n",
  "src/ipn/receptor.ts": fn("recibir(cuerpo: string)", "return JSON.parse(cuerpo);"),
  "src/auth/sesiones.ts": "export const sesiones = new Map<string, { usuario: string }>();\n",
  "src/auth/guards.ts": fn("autenticado(token?: string)", "return Boolean(token);"),
  "src/sdk/cliente.ts": 'export const VERSION_SDK = "3";\n',
  "src/api/index.ts": 'export const rutas = ["/pagos", "/webhooks"];\n',
  "src/lib/logger.ts": fn("log(mensaje: string)", "console.log(mensaje);"),
  "src/lib/http.ts": fn("ok(datos: unknown)", "return Response.json(datos);"),
};

type Siembra = { rama: string; mensaje: string; archivos: string[]; pr?: string; mergear?: boolean };
const RAMAS: Siembra[] = [
  {
    rama: "feat/PAY-8-hmac",
    mensaje: "Firma HMAC en las notificaciones IPN",
    archivos: ["src/ipn/firma.ts", "src/ipn/firma.test.ts", "src/ipn/receptor.ts"],
    pr: "PAY-8: firma HMAC en IPN",
    mergear: true,
  },
  {
    rama: "feat/PAY-9-auth",
    mensaje: "Refactor del módulo auth",
    archivos: ["src/auth/sesiones.ts", "src/auth/guards.ts", "src/auth/auth.test.ts"],
    pr: "PAY-9: refactor del módulo auth",
  },
  {
    rama: "feat/PAY-11-retries",
    mensaje: "Reintentos de webhook con backoff",
    archivos: ["src/webhooks/cola.ts", "src/webhooks/backoff.ts"],
    pr: "PAY-11: reintentos de webhook",
  },
  {
    rama: "feat/PAY-12-api",
    mensaje: "API de cobro con Yape",
    archivos: ["src/payments/yape.ts", "src/payments/yape.test.ts", "src/payments/index.ts", "src/checkout/metodos.ts"],
    pr: "PAY-12: API de cobro con Yape",
  },
  {
    rama: "feat/PAY-12-webhook",
    mensaje: "Webhook de confirmación de Yape",
    archivos: ["src/payments/webhook.ts", "src/payments/webhook.test.ts"],
  },
  {
    rama: "hotfix/checkout-fix",
    mensaje: "Corrige el total del carrito",
    archivos: ["src/checkout/total.ts", "src/checkout/total.test.ts"],
  },
  {
    rama: "experimento-graphql",
    mensaje: "Prueba de una API GraphQL",
    archivos: [
      "src/api/schema.graphql",
      "src/api/resolvers.ts",
      "src/api/server.ts",
      "src/api/context.ts",
      "src/api/index.ts",
    ],
  },
  {
    rama: "chore/logging",
    mensaje: "Mejoras de logging",
    archivos: ["src/lib/logger.ts", "src/lib/http.ts", "src/lib/errores.ts"],
    pr: "Mejoras de logging",
  },
];

const es404 = (e: unknown) => (e as { status?: number }).status === 404;

async function punta(rama: string): Promise<string | null> {
  try {
    return (await gh.git.getRef({ ...repo, ref: `heads/${rama}` })).data.object.sha;
  } catch (e) {
    if (es404(e)) return null;
    throw e;
  }
}

/** Un commit sobre `padre`, sin author/committer: GitHub pone la cuenta del token y la fecha actual. */
async function commit(padre: string, mensaje: string, archivos: Record<string, string>) {
  const { data: base } = await gh.git.getCommit({ ...repo, commit_sha: padre });
  const { data: tree } = await gh.git.createTree({
    ...repo,
    base_tree: base.tree.sha,
    tree: Object.entries(archivos).map(([path, content]) => ({ path, mode: "100644", type: "blob", content })),
  });
  return (await gh.git.createCommit({ ...repo, message: mensaje, tree: tree.sha, parents: [padre] })).data.sha;
}

// --- main -------------------------------------------------------------------
const { data: info } = await gh.repos.get(repo);
const principal = info.default_branch;
let base = (await punta(principal))!;
const { data: arbol } = await gh.git.getTree({ ...repo, tree_sha: base, recursive: "1" });
if (!arbol.tree.some((f) => f.path === "src/checkout/total.ts")) {
  base = await commit(base, "Esqueleto de la app de pagos", BASE);
  await gh.git.updateRef({ ...repo, ref: `heads/${principal}`, sha: base, force: false });
  console.log(`${principal}: esqueleto creado`);
}

// --- ramas y PRs ------------------------------------------------------------
for (const s of RAMAS) {
  if (!(await punta(s.rama))) {
    const archivos = Object.fromEntries(
      s.archivos.map((a) => [a, `${BASE[a] ?? ""}${a.endsWith(".graphql") ? "#" : "//"} ${s.mensaje}\n`]),
    );
    const sha = await commit(base, s.mensaje, archivos);
    await gh.git.createRef({ ...repo, ref: `refs/heads/${s.rama}`, sha });
    console.log(`rama ${s.rama}`);
  }
  if (!s.pr) continue;
  const { data: prs } = await gh.pulls.list({ ...repo, state: "all", head: `${owner}:${s.rama}` });
  let pr = prs[0] as { number: number; merged_at: string | null } | undefined;
  if (!pr) {
    pr = (
      await gh.pulls.create({
        ...repo,
        head: s.rama,
        base: principal,
        title: s.pr,
        body: "PR de la historia de la demo de Repo Hub.",
      })
    ).data;
    console.log(`PR #${pr.number} ${s.pr}`);
  }
  if (s.mergear && !pr.merged_at) {
    await gh.pulls.merge({ ...repo, pull_number: pr.number });
    console.log(`PR #${pr.number} mergeado`);
  }
}

// --- hub --------------------------------------------------------------------
const hub = new RamaHub(gh, repo);
const trailer = `\n\nActor: ${(await gh.users.getAuthenticated()).data.login} via script`;
const rutas = readdirSync(FIXTURES, { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile())
  .map((f) => relative(FIXTURES, join(f.parentPath, f.name)))
  .sort();
for (const ruta of rutas) {
  const contenido = readFileSync(join(FIXTURES, ruta), "utf8");
  const actual = await hub.leer(ruta);
  if (actual?.contenido === contenido) continue;
  await hub.escribir({ ruta, contenido, sha: actual?.sha ?? null, mensaje: `seed_demo ${ruta}${trailer}` });
  console.log(`hub ${ruta}`);
}
for (const carpeta of ["docs/hub/items", "docs/hub/decisions"]) {
  for (const f of await hub.listar(carpeta)) {
    if (rutas.includes(f.ruta)) continue;
    await gh.repos.deleteFile({
      ...repo,
      path: f.ruta,
      branch: hub.rama,
      sha: f.sha,
      message: `seed_demo borra ${f.ruta}${trailer}`,
      author: HUB_BOT,
      committer: HUB_BOT,
    });
    console.log(`hub borra ${f.ruta}`);
  }
}
console.log("Listo");
