/** HU-24 y HU-25 · Qué se ve antes y después de conectar cada tipo de repo, o de crear uno. */
import { describe, expect, it } from "vitest";
import { bloqueAgentes } from "@/domain/agents-md";
import {
  bloqueoDe,
  nombreDeRepo,
  pasosDeConexion,
  pasosDeCreacion,
  pasosHechos,
  type Conexion,
  type Revision,
} from "@/domain/conexion";
import { enlacesGithub } from "@/domain/enlaces";

const R = "https://github.com/glender222/mi-app";
const REPO: Revision = {
  owner: "glender222",
  nombre: "mi-app",
  privado: true,
  puedeEscribir: true,
  principal: "main",
  ramas: ["main", "dev"],
  protegidas: [],
  hub: null,
  agentsAlDia: false,
  proyecto: null,
};
const HUB = { clave: "PAY", ramaBase: "main" };

describe("antes de conectar", () => {
  const SYNC = "Primera sincronización";

  it.each<[string, Partial<Revision> & { base?: string }, string[]]>([
    ["un repo vacío", { ramas: [] }, ["Primer commit: `AGENTS.md` en `main`", "Se crea la rama `hub`"]],
    [
      "un repo con commits",
      {},
      ["Se crea la rama `hub`", "en `AGENTS.md` de `main`. El resto del archivo no se toca", SYNC],
    ],
    [
      "un repo con master",
      { principal: "master", ramas: ["master"] },
      ["Se crea la rama `hub`", "en `AGENTS.md` de `master`", SYNC],
    ],
    [
      "la rama principal protegida",
      { protegidas: ["main"] },
      ["Se crea la rama `hub`", "`main` está protegida, así que Repo Hub no escribe en ella", SYNC],
    ],
    [
      "otra rama base, aunque la principal esté protegida",
      { base: "dev", protegidas: ["main"] },
      ["Se crea la rama `hub`", "en `AGENTS.md` de `dev`", SYNC],
    ],
    [
      "otra rama base, protegida",
      { base: "dev", protegidas: ["dev"] },
      ["Se crea la rama `hub`", "`dev` está protegida, así que Repo Hub no escribe en ella", SYNC],
    ],
    [
      "una rama hub de Repo Hub",
      { hub: HUB },
      ["Se conserva la rama `hub` que ya tiene, con su clave `PAY` y su plan", "en `AGENTS.md` de `main`", SYNC],
    ],
    [
      "una rama hub de Repo Hub con otra rama base",
      { hub: { clave: "PAY", ramaBase: "dev" } },
      ["Se conserva la rama `hub`", "en `AGENTS.md` de `dev`", SYNC],
    ],
    [
      "una rama hub de Repo Hub con una rama base que ya no existe",
      { hub: { clave: "PAY", ramaBase: "vieja" } },
      ["Se conserva la rama `hub`", "en `AGENTS.md` de `main`", SYNC],
    ],
    [
      "una rama hub de Repo Hub y AGENTS.md al día, aunque main esté protegida",
      { hub: HUB, agentsAlDia: true, protegidas: ["main"] },
      ["Se conserva la rama `hub`", "`AGENTS.md` ya tiene el bloque de Repo Hub: no se toca", SYNC],
    ],
  ])("%s: dice qué va a pasar", (_, { base, ...cambios }, pasos) => {
    const r = { ...REPO, ...cambios };
    expect(bloqueoDe(r)).toBeNull();
    const textos = pasosDeConexion(r, base ?? r.principal).map((p) => p.texto);
    expect(textos).toEqual(pasos.map((t) => expect.stringContaining(t)));
  });

  it("en un repo público avisa que el plan también lo será", () => {
    const textos = (privado: boolean) => pasosDeConexion({ ...REPO, privado }, "main").map((p) => p.texto);
    expect(textos(false).join()).toContain("El repo es público, así que cualquiera puede leerlo");
    expect(textos(true).join()).not.toContain("público");
  });

  it.each<[string, Partial<Revision>, ReturnType<typeof bloqueoDe>]>([
    [
      "ya está conectado y soy parte",
      { proyecto: { owner: "ana", soyMiembro: true } },
      { code: "ALREADY_LINKED", abrir: "proyecto", texto: expect.stringContaining("eres parte del proyecto") },
    ],
    [
      "ya está conectado y no soy parte",
      { proyecto: { owner: "ana", soyMiembro: false } },
      { code: "ALREADY_LINKED", abrir: null, texto: expect.stringContaining("Pídele una invitación a `@ana`") },
    ],
    [
      "no puedo escribir",
      { puedeEscribir: false },
      { code: "NOT_ALLOWED", abrir: null, texto: "No tienes permiso de escritura en `glender222/mi-app`." },
    ],
    [
      "su rama hub no es de Repo Hub",
      { hub: "ajena" },
      { code: "CONFLICT", abrir: "rama_hub", texto: expect.stringContaining("no es de Repo Hub") },
    ],
  ])("%s: dice por qué no se puede", (_, cambios, bloqueo) => {
    expect(bloqueoDe({ ...REPO, ...cambios })).toEqual(bloqueo);
  });
});

describe("antes de crear un repo", () => {
  it("dice qué va a pasar: el repo, el primer commit y la rama hub", () => {
    const textos = (privado: boolean) =>
      pasosDeCreacion({ owner: "glender222", nombre: "mi-app", privado }).map((p) => p.texto);
    expect(textos(true)).toEqual([
      "Se crea `glender222/mi-app`, privado, en tu cuenta de GitHub.",
      "Primer commit: `AGENTS.md`, con las instrucciones de Repo Hub para los agentes.",
      "Se crea la rama `hub`, sin código: solo `docs/hub/`, donde vive el plan.",
    ]);
    expect(textos(false)[0]).toContain("`glender222/mi-app`, público,");
    expect(textos(false)[2]).toContain("El repo es público, así que cualquiera puede leerlo");
  });

  it.each([
    ["mi-app", "mi-app"],
    ["mi-", "mi-"],
    ["  Mi App  ", "Mi-App"],
    ["Gestión de años", "Gestion-de-anos"],
    ["¿pagos/cobros?", "pagos-cobros"],
    [".github", ".github"],
    ["a".repeat(120), "a".repeat(100)],
    [" ¿? ", ""],
  ])("el nombre %j queda como %j", (texto, nombre) => {
    expect(nombreDeRepo(texto)).toBe(nombre);
  });
});

describe("al terminar", () => {
  const C: Conexion = {
    owner: "glender222",
    nombre: "mi-app",
    repoNuevo: null,
    clave: "PAY",
    ramaBase: "master",
    hub: "creada",
    agents: { modo: "escrito", rama: "master" },
    sync: { ramas: 2 },
  };
  const pasos = (cambios: Partial<Conexion> = {}) => pasosHechos({ ...C, ...cambios }, enlacesGithub(C));

  it("dice qué se hizo, con links a la rama hub y a AGENTS.md", () => {
    expect(pasos().map((p) => [p.bien, p.texto, p.link?.url])).toEqual([
      [true, "Rama `hub` creada, con la clave `PAY` y la rama base `master`.", `${R}/tree/hub`],
      [true, "Bloque de Repo Hub escrito en `AGENTS.md` de `master`.", `${R}/blob/master/AGENTS.md`],
      [true, "Primera sincronización: 2 ramas activas.", undefined],
    ]);
  });

  it("si Repo Hub creó el repo, también lo dice", () => {
    expect(pasos({ repoNuevo: { privado: true } }).map((p) => p.texto)).toEqual([
      "Repo privado creado en tu cuenta.",
      ...pasos().map((p) => p.texto),
    ]);
    expect(pasos({ repoNuevo: { privado: false } })[0]!.texto).toBe("Repo público creado en tu cuenta.");
  });

  it("dice qué se conservó", () => {
    const [hub, agents, sync] = pasos({
      hub: "conservada",
      agents: { modo: "al_dia", rama: "master" },
      sync: { ramas: 1 },
    });
    expect(hub!.texto).toBe("Rama `hub` conservada, con su clave `PAY` y su plan.");
    expect(agents!.texto).toBe("`AGENTS.md` ya tenía el bloque de Repo Hub: no se tocó.");
    expect(sync!.texto).toBe("Primera sincronización: 1 rama activa.");
    expect(pasos({ sync: { ramas: 0 } })[2]!.texto).toBe("Primera sincronización: todavía no hay ramas activas.");
  });

  it("con la rama protegida da el bloque para copiar y el link para pegarlo", () => {
    const url = `${R}/edit/master/AGENTS.md`;
    const manual = { modo: "manual" as const, rama: "master", bloque: bloqueAgentes("PAY"), url };
    const [, agents] = pasos({ agents: { ...manual, motivo: null } });
    expect(agents).toMatchObject({ bien: false, copiar: manual.bloque, link: { url: manual.url } });
    expect(agents!.texto).toContain("`master` está protegida, así que Repo Hub no escribió en ella.");
    const [, regla] = pasos({ agents: { ...manual, motivo: "GitHub respondió: hace falta un PR." } });
    expect(regla!.texto).toMatch(/^GitHub respondió: hace falta un PR\. Copia este bloque/);
  });

  it("si la primera sincronización falló, lo dice con el motivo", () => {
    const [, , sync] = pasos({ sync: { error: "La rama base main no existe." } });
    expect(sync).toMatchObject({ bien: false });
    expect(sync!.texto).toBe(
      "La primera sincronización falló: La rama base main no existe. " +
        "El proyecto quedó creado; puedes reintentar al abrirlo.",
    );
  });
});
