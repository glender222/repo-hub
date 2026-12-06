/** HU-02: rama hub huérfana y bloque de AGENTS.md idempotente. */
import { Octokit } from "@octokit/rest";
import { beforeEach, describe, expect, it } from "vitest";
import { asegurarAgentsMd, asegurarRamaHub, infoRepo } from "@/adapters/github/bootstrap";
import { bloqueAgentes, conBloque, FIN, INICIO } from "@/domain/agents-md";
import { proyectoDemo } from "@/demo/cargar";
import { leerConfig } from "@/domain/markdown";
import { Config, toolInputs } from "@/domain/schemas";
import { getItemSalida } from "@/domain/vista";
import { githubFalso } from "./github-falso";
import { server } from "./setup";

const REPO = { owner: "glender222", repo: "pagos-app" };
const ACTOR = { miembro: "glender222", via: "ui" as const };
const CONFIG = Config.parse({ clave: "PAY" });
const MCP = "https://repo-hub.glendervargas.me/api/mcp";

let gh: ReturnType<typeof githubFalso>;
const octokit = new Octokit({ auth: "token-de-prueba" });

beforeEach(() => {
  gh = githubFalso();
  server.use(...gh.handlers);
});

describe("bloque de AGENTS.md", () => {
  const bloque = bloqueAgentes({ clave: "PAY", urlMcp: MCP });

  it("lleva la clave, la URL del MCP y los marcadores", () => {
    expect(bloque.startsWith(INICIO)).toBe(true);
    expect(bloque.endsWith(FIN)).toBe(true);
    expect(bloque).toContain("**PAY**");
    expect(bloque).toContain(MCP);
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
    expect(await infoRepo(octokit, REPO)).toEqual({ ramaPrincipal: "main", puedeEscribir: true, privado: true });
  });

  it("sin permiso de push", async () => {
    gh.info.permissions = { push: false, admin: false };
    expect((await infoRepo(octokit, REPO)).puedeEscribir).toBe(false);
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

describe("AGENTS.md en la rama principal", () => {
  it("lo crea si no existe y no vuelve a escribir si ya está al día", async () => {
    expect(await asegurarAgentsMd(octokit, REPO, "main", { clave: "PAY", urlMcp: MCP, actor: ACTOR })).toEqual({
      modo: "commit",
    });
    expect(gh.contenido("AGENTS.md", "main")).toContain(INICIO);
    expect(await asegurarAgentsMd(octokit, REPO, "main", { clave: "PAY", urlMcp: MCP, actor: ACTOR })).toEqual({
      modo: "sin_cambios",
    });
    expect(gh.commits.filter((c) => c.ruta === "AGENTS.md")).toHaveLength(1);
  });

  it("conserva lo que el equipo ya tenía", async () => {
    gh.poner("AGENTS.md", "# Nuestras reglas\n\nNada de any.\n", "main");
    await asegurarAgentsMd(octokit, REPO, "main", { clave: "PAY", urlMcp: MCP, actor: ACTOR });
    expect(gh.contenido("AGENTS.md", "main")!.startsWith("# Nuestras reglas\n\nNada de any.\n\n")).toBe(true);
  });

  it("si main está protegida, abre un PR con el bloque y no falla", async () => {
    gh.poner("AGENTS.md", "# Reglas\n", "main");
    gh.protegidas.add("main");
    const r = await asegurarAgentsMd(octokit, REPO, "main", { clave: "PAY", urlMcp: MCP, actor: ACTOR });
    expect(r).toEqual({ modo: "pr", url: "https://github.com/glender222/pagos-app/pull/1" });
    expect(gh.contenido("AGENTS.md", "main")).toBe("# Reglas\n");
    expect(gh.contenido("AGENTS.md", "repo-hub/agents-md")).toContain(INICIO);
    expect(gh.prs[0]).toMatchObject({ head: "repo-hub/agents-md", base: "main" });
    // Repetirlo reutiliza el PR abierto.
    expect(await asegurarAgentsMd(octokit, REPO, "main", { clave: "PAY", urlMcp: MCP, actor: ACTOR })).toEqual(r);
    expect(gh.prs).toHaveLength(1);
  });
});
