/** HU-08/HU-09: ramas y PRs del repo con sus archivos (una fila por rama). */
import { Octokit } from "@octokit/rest";
import { beforeEach, describe, expect, it } from "vitest";
import { enParalelo, leerRamas } from "@/adapters/github/repo";
import { githubFalso } from "./github-falso";
import { server } from "./setup";

const REPO = { owner: "glender222", repo: "pagos-app" };
const AHORA = new Date("2026-12-06T17:00:00Z");
const hace = (dias: number) => new Date(AHORA.getTime() - dias * 864e5).toISOString();
const octokit = new Octokit({ auth: "token-de-prueba" });
const leer = () => leerRamas(octokit, REPO, { base: "main", diasActividad: 30, ahora: AHORA });

let gh: ReturnType<typeof githubFalso>;
beforeEach(() => {
  gh = githubFalso();
  gh.poner("docs/hub/config.yml", "clave: PAY\n");
  server.use(...gh.handlers);
});

describe("leerRamas", () => {
  it("trae las ramas activas con autor, archivos y fecha; no la base ni la hub", async () => {
    gh.ramaTrabajo("feat/PAY-12-api", { autor: "ana", archivos: ["src/payments/yape.ts"], fecha: hace(1) });
    const ramas = await leer();
    expect(ramas).toEqual([
      expect.objectContaining({
        nombre: "feat/PAY-12-api",
        autor: "ana",
        archivos: ["src/payments/yape.ts"],
        ultimoCommit: hace(1),
        pr: null,
      }),
    ]);
    expect(ramas[0]!.sha).toMatch(/^[0-9a-f]{40}$/);
  });

  it("deja fuera las ramas sin actividad en 30 días, salvo que tengan un PR abierto", async () => {
    gh.ramaTrabajo("experimento-viejo", { autor: "beto", archivos: ["src/api/a.ts"], fecha: hace(45) });
    gh.ramaTrabajo("feat/largo", { autor: "beto", archivos: ["src/api/b.ts"], fecha: hace(45) });
    gh.prTrabajo({
      numero: 7,
      rama: "feat/largo",
      titulo: "Trabajo largo",
      autor: "beto",
      estado: "abierto",
      actualizado: hace(40),
      archivos: ["src/api/b.ts"],
    });
    expect((await leer()).map((r) => r.nombre)).toEqual(["feat/largo"]);
  });

  it("una rama con PR es una sola fila, con el PR adentro", async () => {
    gh.ramaTrabajo("feat/PAY-9-auth", { autor: "beto", archivos: ["src/auth/a.ts"], fecha: hace(2) });
    gh.prTrabajo({
      numero: 39,
      rama: "feat/PAY-9-auth",
      titulo: "Refactor auth",
      autor: "beto",
      estado: "abierto",
      actualizado: hace(1),
      archivos: ["src/auth/a.ts"],
    });
    const ramas = await leer();
    expect(ramas).toHaveLength(1);
    expect(ramas[0]!.pr).toEqual({ numero: 39, titulo: "Refactor auth", estado: "abierto" });
    expect(gh.llamadas.prFiles).toBe(0); // los archivos salen del compare de la rama
  });

  it("un PR mergeado cuya rama se borró es una fila con los archivos del PR", async () => {
    gh.prTrabajo({
      numero: 30,
      rama: "feat/PAY-8-hmac",
      titulo: "PAY-8 firma HMAC",
      autor: "ana",
      estado: "mergeado",
      actualizado: hace(3),
      archivos: ["src/ipn/hmac.ts"],
    });
    expect(await leer()).toEqual([
      {
        nombre: "feat/PAY-8-hmac",
        autor: "ana",
        archivos: ["src/ipn/hmac.ts"],
        ultimoCommit: hace(3),
        pr: { numero: 30, titulo: "PAY-8 firma HMAC", estado: "mergeado" },
      },
    ]);
  });

  it("un PR mergeado cuya rama sigue existiendo conserva los archivos del PR", async () => {
    gh.poner("README.md", "x", "feat/PAY-8-hmac"); // existe, pero sin commits propios respecto de main
    gh.prTrabajo({
      numero: 1,
      rama: "feat/PAY-8-hmac",
      titulo: "PAY-8",
      autor: "ana",
      estado: "mergeado",
      actualizado: hace(1),
      archivos: ["src/ipn/firma.ts"],
    });
    expect(await leer()).toEqual([
      expect.objectContaining({ nombre: "feat/PAY-8-hmac", autor: "ana", archivos: ["src/ipn/firma.ts"] }),
    ]);
  });

  it("ignora los PRs de forks y los cerrados hace más de 30 días", async () => {
    gh.prTrabajo({
      numero: 1,
      rama: "fork/x",
      titulo: "Desde un fork",
      autor: "otro",
      estado: "abierto",
      actualizado: hace(1),
      archivos: ["src/a.ts"],
      fork: true,
    });
    gh.prTrabajo({
      numero: 2,
      rama: "viejo",
      titulo: "Viejo",
      autor: "ana",
      estado: "mergeado",
      actualizado: hace(60),
      archivos: ["src/a.ts"],
    });
    expect(await leer()).toEqual([]);
  });

  it("sin cuenta de GitHub asociada, el autor es el nombre del commit", async () => {
    gh.ramaTrabajo("hotfix/x", {
      autor: "Clara M",
      archivos: ["src/checkout/total.ts"],
      fecha: hace(0),
      sinCuenta: true,
    });
    expect((await leer())[0]!.autor).toBe("Clara M");
  });

  it("se salta una rama sin historia en común con la base y lee las demás (HU-24)", async () => {
    gh.ramaTrabajo("feat/PAY-12-api", { autor: "ana", archivos: ["src/payments/yape.ts"], fecha: hace(1) });
    gh.ramaTrabajo("gh-pages", { autor: "ana", archivos: ["index.html"], fecha: hace(1) });
    gh.huerfanas.add("gh-pages");
    expect((await leer()).map((r) => r.nombre)).toEqual(["feat/PAY-12-api"]);
  });

  it("si la rama base no existe lo dice, antes de comparar (HU-24)", async () => {
    gh.ramaTrabajo("feat/PAY-12-api", { autor: "ana", archivos: ["src/payments/yape.ts"], fecha: hace(1) });
    await expect(leerRamas(octokit, REPO, { base: "develop", diasActividad: 30, ahora: AHORA })).rejects.toMatchObject({
      code: "VALIDATION",
      message: "La rama base `develop` no existe en `glender222/pagos-app`. El owner puede elegir otra en Ajustes.",
    });
    expect(gh.llamadas.compare).toBe(0);
  });

  it("con otra rama base, la principal no es una rama de trabajo; una publicación tampoco (HU-24)", async () => {
    gh.poner("README.md", "x", "develop");
    gh.ramaTrabajo("main", { autor: "ana", archivos: ["README.md"], fecha: hace(1) }); // va delante de develop
    gh.ramaTrabajo("feat/PAY-12-api", { autor: "ana", archivos: ["src/payments/yape.ts"], fecha: hace(1) });
    const pr = { autor: "ana", estado: "abierto" as const, actualizado: hace(1), archivos: ["src/todo.ts"] };
    gh.prTrabajo({ numero: 8, rama: "develop", titulo: "Publicar 2.0", ...pr });
    gh.prTrabajo({ numero: 9, rama: "main", titulo: "Traer main a develop", ...pr });
    const ramas = await leerRamas(octokit, REPO, { base: "develop", diasActividad: 30, ahora: AHORA });
    expect(ramas.map((r) => r.nombre)).toEqual(["feat/PAY-12-api"]);
  });

  it("una rama sin commits propios y sin PR no aparece", async () => {
    gh.poner("README.md", "x", "copia-de-main");
    expect(await leer()).toEqual([]);
  });
});

describe("enParalelo", () => {
  it("respeta el orden y el límite de concurrencia", async () => {
    let activos = 0;
    let maximo = 0;
    const r = await enParalelo([1, 2, 3, 4, 5, 6], 2, async (n) => {
      activos++;
      maximo = Math.max(maximo, activos);
      await new Promise((ok) => setTimeout(ok, 5));
      activos--;
      return n * 10;
    });
    expect(r).toEqual([10, 20, 30, 40, 50, 60]);
    expect(maximo).toBe(2);
  });
});
