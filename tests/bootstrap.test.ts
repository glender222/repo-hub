/** HU-02 y HU-24: revisar un repo, rama hub huérfana y bloque de AGENTS.md idempotente. */
import { Octokit } from "@octokit/rest";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import { asegurarAgentsMd, asegurarRamaHub, infoRepo, iniciarRepo } from "@/adapters/github/bootstrap";
import { bloqueAgentes, conBloque, FIN, INICIO, URL_MCP } from "@/domain/agents-md";
import { proyectoDemo } from "@/demo/cargar";
import { leerConfig } from "@/domain/markdown";
import { Config, toolInputs } from "@/domain/schemas";
import { getItemSalida } from "@/domain/vista";
import { githubFalso } from "./github-falso";
import { server } from "./setup";

const REPO = { owner: "glender222", repo: "pagos-app" };
const ACTOR = { miembro: "glender222", via: "ui" as const };
const CONFIG = Config.parse({ clave: "PAY" });

let gh: ReturnType<typeof githubFalso>;
const octokit = new Octokit({ auth: "token-de-prueba" });

beforeEach(() => {
  gh = githubFalso();
  server.use(...gh.handlers);
});

describe("bloque de AGENTS.md", () => {
  const bloque = bloqueAgentes("PAY");

  it("lleva la clave, la URL del MCP y los marcadores", () => {
    expect(bloque.startsWith(INICIO)).toBe(true);
    expect(bloque.endsWith(FIN)).toBe(true);
    expect(bloque).toContain("**PAY**");
    expect(bloque).toContain(URL_MCP);
  });

  it("solo nombra tools y campos que existen, y pide usar la rama sugerida", () => {
    const nombrados = [...bloque.matchAll(/`([a-z]+(?:_[a-z]+)+)`/g)].map((m) => m[1]!);
    const tarea = getItemSalida(proyectoDemo(), "PAY-12")!.tareas[0]!;
    expect(nombrados.filter((n) => !(n in toolInputs) && !(n in tarea))).toEqual([]);
    expect(nombrados).toEqual(expect.arrayContaining(["get_item", "claim_task", "rama_sugerida", "update_task"]));
  });

  it("sin archivo, el archivo es el bloque", () => {
    expect(conBloque(null, bloque)).toBe(`${bloque}\n`);
  });

  it("si no hay marcadores, se agrega al final sin tocar lo demás", () => {
    const propio = "# Reglas del equipo\n\nUsar pnpm.\n";
    const r = conBloque(propio, bloque);
    expect(r.startsWith("# Reglas del equipo\n\nUsar pnpm.\n\n")).toBe(true);
    expect(r).toContain(bloque);
  });

  it("si hay marcadores, reemplaza solo lo de adentro", () => {
    const viejo = `# Arriba\n\n${INICIO}\nversión vieja\n${FIN}\n\n# Abajo\n`;
    expect(conBloque(viejo, bloque)).toBe(`# Arriba\n\n${bloque}\n\n# Abajo\n`);
  });

  it("es idempotente", () => {
    const una = conBloque("# Equipo\n", bloque);
    expect(conBloque(una, bloque)).toBe(una);
  });
});

describe("infoRepo", () => {
  it("rama principal y permiso de escritura", async () => {
    expect(await infoRepo(octokit, REPO)).toEqual({
      owner: "glender222",
      nombre: "pagos-app",
      privado: true,
      puedeEscribir: true,
      principal: "main",
      ramas: ["main"],
      protegidas: [],
      hub: null,
      agentsAlDia: false,
    });
  });

  it("sin permiso de push", async () => {
    gh.info.permissions = { push: false, admin: false };
    expect((await infoRepo(octokit, REPO)).puedeEscribir).toBe(false);
  });

  it("propone la rama principal primero, sea cual sea, y dice cuáles están protegidas", async () => {
    gh = githubFalso("glender222", "pagos-app", { principal: "master" });
    server.use(...gh.handlers);
    gh.ramas.clear(); // GitHub las da en orden alfabético
    gh.poner("README.md", "x", "dev");
    gh.poner("README.md", "x", "master");
    gh.protegidas.add("master");
    expect(await infoRepo(octokit, REPO)).toMatchObject({
      principal: "master",
      ramas: ["master", "dev"],
      protegidas: ["master"],
    });
  });

  it("un repo vacío no tiene ramas, pero sí el nombre de la principal", async () => {
    server.use(...githubFalso("glender222", "pagos-app", { vacio: true }).handlers);
    expect(await infoRepo(octokit, REPO)).toMatchObject({ principal: "main", ramas: [], hub: null });
  });

  it("distingue una rama hub de Repo Hub de una ajena", async () => {
    gh.poner("index.html", "otra cosa");
    expect((await infoRepo(octokit, REPO)).hub).toBe("ajena");
    gh.poner("docs/hub/config.yml", "clave: [esto no es una clave]\n");
    expect((await infoRepo(octokit, REPO)).hub).toBe("ajena");
    gh.poner("docs/hub/config.yml", "clave: PAY\nrama_base: dev\n");
    const info = await infoRepo(octokit, REPO);
    expect(info).toMatchObject({ hub: { clave: "PAY", ramaBase: "dev" }, ramas: ["main"], agentsAlDia: false });
    gh.poner("AGENTS.md", conBloque("# Reglas\n", bloqueAgentes("PAY")), "main");
    expect((await infoRepo(octokit, REPO)).agentsAlDia).toBe(true);
    // Si su rama base existe, el bloque tiene que estar ahí: de ella salen las ramas de trabajo.
    gh.poner("README.md", "x", "dev");
    expect((await infoRepo(octokit, REPO)).agentsAlDia).toBe(false);
    gh.poner("AGENTS.md", `${bloqueAgentes("PAY")}\n`, "dev");
    expect((await infoRepo(octokit, REPO)).agentsAlDia).toBe(true);
  });

  it("si no existe o no tengo acceso, lo dice", async () => {
    server.use(
      http.get("https://api.github.com/repos/glender222/pagos-app", () => new HttpResponse(null, { status: 404 })),
    );
    await expect(infoRepo(octokit, REPO)).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: "No existe `glender222/pagos-app` o no tienes acceso",
    });
  });
});

describe("repo vacío", () => {
  it("el primer commit es AGENTS.md en la rama principal y después se puede crear la rama hub", async () => {
    gh = githubFalso("glender222", "pagos-app", { principal: "trunk", vacio: true });
    server.use(...gh.handlers);
    await expect(asegurarRamaHub(octokit, REPO, CONFIG, ACTOR)).rejects.toMatchObject({ status: 409 });
    await iniciarRepo(octokit, REPO, { clave: "PAY", actor: ACTOR });
    await asegurarRamaHub(octokit, REPO, CONFIG, ACTOR);
    expect(gh.commits.map((c) => [c.rama, c.ruta, c.mensaje.split("\n")[0], c.autor.name])).toEqual([
      ["trunk", "AGENTS.md", "setup_agents_md PAY", "hub-bot"],
      ["hub", "docs/hub/config.yml", "create_project PAY", "hub-bot"],
    ]);
    expect(gh.contenido("AGENTS.md", "trunk")).toBe(`${bloqueAgentes("PAY")}\n`);
    expect(gh.commits[1]!.padres).toEqual([]);
  });
});

describe("rama hub", () => {
  it("la crea huérfana, con config.yml y autor hub-bot", async () => {
    const r = await asegurarRamaHub(octokit, REPO, CONFIG, ACTOR);
    expect(r.creada).toBe(true);
    expect(leerConfig(gh.contenido("docs/hub/config.yml")!).clave).toBe("PAY");
    const c = gh.commits.find((x) => x.rama === "hub")!;
    expect(c.padres).toEqual([]);
    expect(c.autor).toEqual({ name: "hub-bot", email: "hub-bot@glendervargas.me" });
    expect(c.mensaje).toBe("create_project PAY\n\nActor: glender222 via ui");
  });

  it("si ya existe, la reutiliza y conserva su config", async () => {
    gh.poner("docs/hub/config.yml", "clave: PAGO\ndias_actividad: 10\n");
    const r = await asegurarRamaHub(octokit, REPO, CONFIG, ACTOR);
    expect(r).toMatchObject({ creada: false, config: { clave: "PAGO", dias_actividad: 10 } });
    expect(gh.commits).toHaveLength(0);
  });
});

describe("bloque de AGENTS.md", () => {
  const asegurar = (protegida = false) =>
    asegurarAgentsMd(octokit, REPO, { rama: "main", protegida, clave: "PAY", actor: ACTOR });

  it("lo crea si no existe y no vuelve a escribir si ya está al día", async () => {
    expect(await asegurar()).toEqual({ modo: "escrito", rama: "main" });
    expect(gh.contenido("AGENTS.md", "main")).toContain(INICIO);
    expect(await asegurar()).toEqual({ modo: "al_dia", rama: "main" });
    expect(gh.commits.filter((c) => c.ruta === "AGENTS.md")).toHaveLength(1);
  });

  it("conserva lo que el equipo ya tenía", async () => {
    gh.poner("AGENTS.md", "# Nuestras reglas\n\nNada de any.\n", "main");
    await asegurar();
    expect(gh.contenido("AGENTS.md", "main")!.startsWith("# Nuestras reglas\n\nNada de any.\n\n")).toBe(true);
  });

  it("si main está protegida no crea rama, commit ni PR: devuelve el bloque y el link (HU-24)", async () => {
    gh.protegidas.add("main");
    expect(await asegurar(true)).toEqual({
      modo: "manual",
      rama: "main",
      motivo: null,
      bloque: bloqueAgentes("PAY"),
      url: "https://github.com/glender222/pagos-app/new/main?filename=AGENTS.md",
    });
    gh.poner("AGENTS.md", "# Reglas\n", "main");
    const editar = "https://github.com/glender222/pagos-app/edit/main/AGENTS.md";
    expect(await asegurar(true)).toMatchObject({ modo: "manual", url: editar });
    // Una regla que GitHub no marca como protección: mismo resultado, con su motivo.
    expect(await asegurar()).toMatchObject({ modo: "manual", motivo: expect.stringContaining("pull request") });
    expect(gh.contenido("AGENTS.md", "main")).toBe("# Reglas\n");
    expect([...gh.ramas.keys()]).toEqual(["main"]);
    expect(gh.commits).toEqual([]);
  });
});
