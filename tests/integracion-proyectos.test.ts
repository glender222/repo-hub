/**
 * HU-02, HU-24 y HU-25 (conectar un repo o crearlo) y lectura del tablero, contra PostgreSQL real y GitHub falso.
 * Corre con TEST_DATABASE=1 (en la CI hay un PostgreSQL de servicio).
 */
import { sql } from "drizzle-orm";
import { http, HttpResponse } from "msw";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { cifrar } from "@/adapters/crypto";
import { cerrarDb, getDb } from "@/adapters/db/client";
import { bloqueoDe } from "@/domain/conexion";
import { escribirItem, leerConfig } from "@/domain/markdown";
import { getEnv } from "@/env";
import { contextoDe } from "@/services/contexto";
import { proyectosDe, registrarIngreso, ultimoProyecto } from "@/services/miembros";
import { updateConfig } from "@/services/ramas";
import { sincronizar } from "@/services/sincronizacion";
import { cargarProyecto } from "@/services/lectura";
import { crearProyecto, crearRepoYProyecto, reposDisponibles, revisarRepo } from "@/services/proyectos";
import { creacionDeRepos, githubFalso } from "./github-falso";
import { server } from "./setup";

describe.runIf(process.env.TEST_DATABASE)("proyectos (integración)", () => {
  let gh: ReturnType<typeof githubFalso>;
  let token: string;

  beforeEach(async () => {
    await getDb().execute(
      sql`truncate actividad, items_indice, decisiones_indice, membresias, proyectos, miembros cascade`,
    );
    gh = githubFalso();
    server.use(...gh.handlers);
    token = cifrar("gho_token_de_prueba", getEnv().ENCRYPTION_KEY);
  });

  afterAll(async () => {
    await cerrarDb();
  });

  const owner = () => registrarIngreso({ githubId: 1, handle: "glender222", nombre: "Glender", avatarUrl: null });

  it("crea el proyecto: rama hub, AGENTS.md, fila con el token cifrado y membresía de owner", async () => {
    const m = await owner();
    const r = await crearProyecto({
      miembro: m,
      repo: "glender222/pagos-app",
      clave: "pay",
      plan: "gratis",
      tokenCifrado: token,
    });
    expect(r.conexion).toMatchObject({ hub: "creada", agents: { modo: "escrito" }, sync: { ramas: 0 } });
    expect(gh.contenido("docs/hub/config.yml")).toContain("clave: PAY");
    expect(gh.contenido("AGENTS.md", "main")).toContain("repo-hub:start");

    const filas = await getDb().execute(sql`select clave, token_owner_cifrado from proyectos`);
    expect(filas.rows).toHaveLength(1);
    expect(filas.rows[0]!.clave).toBe("PAY");
    expect(filas.rows[0]!.token_owner_cifrado).toBe(token);
    expect(String(filas.rows[0]!.token_owner_cifrado)).not.toContain("gho_");
    expect(await ultimoProyecto(m.id)).toMatchObject({ repoOwner: "glender222", repoNombre: "pagos-app" });
  });

  it("es idempotente para el owner y da ALREADY_LINKED a otro usuario", async () => {
    const m = await owner();
    const datos = { repo: "glender222/pagos-app", clave: "PAY", plan: "gratis" as const, tokenCifrado: token };
    await crearProyecto({ miembro: m, ...datos });
    expect(await crearProyecto({ miembro: m, ...datos })).toMatchObject({ conexion: null });
    const otro = await registrarIngreso({ githubId: 2, handle: "ana", nombre: "Ana", avatarUrl: null });
    await expect(crearProyecto({ miembro: otro, ...datos })).rejects.toMatchObject({ code: "ALREADY_LINKED" });
  });

  it("valida la clave y el permiso de escritura", async () => {
    const m = await owner();
    const datos = { miembro: m, repo: "glender222/pagos-app", plan: "gratis" as const, tokenCifrado: token };
    await expect(crearProyecto({ ...datos, clave: "1AB" })).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(crearProyecto({ ...datos, repo: "sin-barra", clave: "PAY" })).rejects.toMatchObject({
      code: "VALIDATION",
    });
    gh.info.permissions = { push: false, admin: false };
    await expect(crearProyecto({ ...datos, clave: "PAY" })).rejects.toMatchObject({ code: "NOT_ALLOWED" });
    expect(gh.commits).toHaveLength(0);
  });

  it("el tablero lee el índice; lo de fuera de la app llega al sincronizar y los inválidos se avisan", async () => {
    const m = await owner();
    await crearProyecto({
      miembro: m,
      repo: "glender222/pagos-app",
      clave: "PAY",
      plan: "gratis",
      tokenCifrado: token,
    });
    gh.poner(
      "docs/hub/items/PAY-1.md",
      escribirItem({
        id: "PAY-1",
        tipo: "feature",
        titulo: "Primero",
        estado: "en_curso",
        owner: "glender222",
        modulos: ["src/a"],
        tareas: [{ id: "T1", titulo: "Hacer", asignado: "glender222", hecha: false, depende_de: null }],
        ramas_vinculadas: [],
        descripcion: "",
      }),
    );
    gh.poner("docs/hub/items/PAY-2.md", "---\nid: PAY-2\nestado: inventado\n---\n");

    // Escrito por fuera de la app: no está en el índice hasta sincronizar.
    expect((await cargarProyecto("glender222", "pagos-app", m))!.proyecto.datos.items).toEqual([]);
    await sincronizar(await contextoDe("glender222", "pagos-app", m, "ui"));

    const c = await cargarProyecto("GLENDER222", "pagos-app", m);
    expect(c!.proyecto.datos.items.map((i) => i.id)).toEqual(["PAY-1"]);
    expect(c!.invalidos).toEqual(["docs/hub/items/PAY-2.md"]);
    expect(c!.proyecto.miembro("glender222")).toMatchObject({ nombre: "Glender", rol: "owner" });

    const ajeno = await registrarIngreso({ githubId: 3, handle: "beto", nombre: null, avatarUrl: null });
    expect(await cargarProyecto("glender222", "pagos-app", ajeno)).toBeNull();
  });

  describe("HU-24 · conectar un repo existente", () => {
    const hace = (horas: number) => new Date(Date.now() - horas * 36e5).toISOString();
    const REPO = "glender222/pagos-app";
    /** Cambia el GitHub falso por uno con otra rama principal o sin commits. */
    const usar = (opciones: Parameters<typeof githubFalso>[2]) => {
      gh = githubFalso("glender222", "pagos-app", opciones);
      server.use(...gh.handlers);
    };
    const conectar = (miembro: { id: number; handle: string }, p: { clave?: string; ramaBase?: string } = {}) =>
      crearProyecto({ miembro, repo: REPO, clave: "PAY", plan: "gratis", tokenCifrado: token, ...p });
    const cargar = async (m: { id: number; handle: string }) => (await cargarProyecto("glender222", "pagos-app", m))!;

    it("con master y una rama huérfana: se compara con master y el tablero abre", async () => {
      usar({ principal: "master" });
      gh.ramaTrabajo("feat/algo", { autor: "ana", archivos: ["src/a.ts"], fecha: hace(1) });
      gh.ramaTrabajo("gh-pages", { autor: "ana", archivos: ["index.html"], fecha: hace(1) });
      gh.huerfanas.add("gh-pages");
      const m = await owner();
      const { conexion } = await conectar(m);
      expect(conexion).toMatchObject({ agents: { rama: "master" }, ramaBase: "master", sync: { ramas: 1 } });
      expect(leerConfig(gh.contenido("docs/hub/config.yml")!).rama_base).toBe("master");
      expect(gh.contenido("AGENTS.md", "master")).toContain("repo-hub:start");
      const c = await cargar(m);
      expect(c.errorSync).toBeNull();
      expect(c.proyecto.ramas.map((r) => r.nombre)).toEqual(["feat/algo"]);
    });

    it("la rama base se puede elegir: ahí va AGENTS.md y la principal no cuenta como rama de trabajo", async () => {
      gh.poner("README.md", "x", "develop");
      gh.ramaTrabajo("main", { autor: "ana", archivos: ["README.md"], fecha: hace(1) }); // va delante de develop
      gh.protegidas.add("main");
      const { conexion } = await conectar(await owner(), { ramaBase: "develop" });
      expect(conexion).toMatchObject({
        ramaBase: "develop",
        agents: { modo: "escrito", rama: "develop" },
        sync: { ramas: 0 },
      });
      expect(gh.contenido("AGENTS.md", "develop")).toContain("repo-hub:start");
      expect(gh.contenido("AGENTS.md", "main")).toBeUndefined();
    });

    it("la rama base tiene que existir", async () => {
      const m = await owner();
      await expect(conectar(m, { ramaBase: "no-existe" })).rejects.toMatchObject({ code: "VALIDATION" });
      await expect(conectar(m, { ramaBase: "hub" })).rejects.toMatchObject({ code: "VALIDATION" });
      expect(gh.commits).toEqual([]);
    });

    it("una rama hub de Repo Hub conserva su clave, su base y su plan", async () => {
      gh.poner("README.md", "x", "develop");
      gh.poner("docs/hub/config.yml", "clave: PAGO\nrama_base: develop\n");
      gh.poner(
        "docs/hub/items/PAGO-1.md",
        escribirItem({
          id: "PAGO-1",
          tipo: "feature",
          titulo: "Ya estaba",
          estado: "en_curso",
          owner: "glender222",
          modulos: [],
          tareas: [],
          ramas_vinculadas: [],
          descripcion: "",
        }),
      );
      const m = await owner();
      const revision = await revisarRepo({ miembroId: m.id, repo: REPO, tokenCifrado: token });
      expect(revision.hub).toEqual({ clave: "PAGO", ramaBase: "develop" });
      const { conexion } = await conectar(m, { clave: "OTRA", ramaBase: "main" });
      expect(conexion).toMatchObject({
        hub: "conservada",
        clave: "PAGO",
        ramaBase: "develop",
        agents: { rama: "develop" },
      });
      const { proyecto } = await cargar(m);
      expect(proyecto.datos.items.map((i) => i.titulo)).toEqual(["Ya estaba"]);
      expect(proyecto.datos.config).toMatchObject({ clave: "PAGO", rama_base: "develop" });
    });

    it("con una rama hub ajena no escribe nada ni crea el proyecto", async () => {
      gh.poner("index.html", "otra cosa");
      const m = await owner();
      await expect(conectar(m)).rejects.toMatchObject({
        code: "CONFLICT",
        message: expect.stringContaining("no es de Repo Hub"),
      });
      expect(gh.commits).toEqual([]);
      expect(gh.contenido("AGENTS.md", "main")).toBeUndefined();
      expect(await proyectosDe(m.id)).toEqual([]);
    });

    it("con la rama principal protegida se conecta igual y da el bloque para pegarlo", async () => {
      gh.protegidas.add("main");
      const { conexion } = await conectar(await owner());
      expect(conexion).toMatchObject({
        hub: "creada",
        agents: { modo: "manual", url: "https://github.com/glender222/pagos-app/new/main?filename=AGENTS.md" },
        sync: { ramas: 0 },
      });
      expect(gh.commits.map((c) => c.rama)).toEqual(["hub"]);
      expect([...gh.ramas.keys()]).toEqual(["main", "hub"]);
    });

    it("un repo vacío: primero AGENTS.md en la principal, después la rama hub, y el tablero abre", async () => {
      usar({ vacio: true });
      const m = await owner();
      const { conexion } = await conectar(m);
      expect(conexion).toMatchObject({ hub: "creada", agents: { modo: "escrito" }, sync: { ramas: 0 } });
      expect(gh.commits.map((c) => [c.rama, c.ruta])).toEqual([
        ["main", "AGENTS.md"],
        ["hub", "docs/hub/config.yml"],
      ]);
      expect(await cargar(m)).toMatchObject({ errorSync: null, invalidos: [], externas: [] });
    });

    it("si la primera sincronización falla, el proyecto abre con el motivo y se puede arreglar", async () => {
      gh.poner("docs/hub/config.yml", "clave: PAY\nrama_base: develop\nramas_ignoradas:\n  - spike/*\n");
      const m = await owner();
      const motivo =
        "La rama base `develop` no existe en `glender222/pagos-app`. El owner puede elegir otra en Ajustes.";
      expect((await conectar(m)).conexion!.sync).toEqual({ error: motivo });
      const c = await cargar(m);
      expect(c.errorSync).toBe(motivo);
      expect(c.proyecto.datos.ultimaSync).toBeNull();

      // Ajustes muestra la config del repo, no la de fábrica: cambiar la base no pierde lo demás.
      const { config } = c.proyecto.datos;
      expect(config).toMatchObject({ rama_base: "develop", ramas_ignoradas: ["spike/*"] });
      const ctx = await contextoDe("glender222", "pagos-app", m, "ui");
      await updateConfig(ctx, { ...config, rama_base: "main" });
      expect(leerConfig(gh.contenido("docs/hub/config.yml")!)).toMatchObject({
        rama_base: "main",
        ramas_ignoradas: ["spike/*"],
      });
      expect(await cargar(m)).toMatchObject({ errorSync: null });
      expect((await cargar(m)).proyecto.datos.ultimaSync).not.toBeNull();
    });

    it("cambiar la rama base: solo el owner, solo a una que exista, y vuelve a sincronizar", async () => {
      gh.ramaTrabajo("develop", { autor: "ana", archivos: ["src/a.ts"], fecha: hace(1) });
      gh.ramaTrabajo("feat/algo", { autor: "ana", archivos: ["src/b.ts"], fecha: hace(1) });
      const m = await owner();
      await conectar(m);
      const ctx = await contextoDe("glender222", "pagos-app", m, "ui");
      const { config } = (await cargar(m)).proyecto.datos;
      const antes = gh.commits.length;
      const cambiar = (rama_base: string, c = ctx) => updateConfig(c, { ...config, rama_base });

      await expect(cambiar("develop", { ...ctx, esOwner: false })).rejects.toMatchObject({ code: "NOT_ALLOWED" });
      for (const mala of ["no-existe", "hub", " "]) {
        await expect(cambiar(mala)).rejects.toMatchObject({ code: "VALIDATION" });
      }
      expect(gh.commits).toHaveLength(antes);
      expect((await cargar(m)).proyecto.ramas.map((r) => r.nombre)).toEqual(["develop", "feat/algo"]);

      await cambiar("develop");
      expect(gh.commits).toHaveLength(antes + 1);
      const { proyecto } = await cargar(m);
      expect(proyecto.datos.config.rama_base).toBe("develop");
      expect(proyecto.ramas.map((r) => r.nombre)).toEqual(["feat/algo"]);
    });

    it("con config.yml roto a mano sigue valiendo la última config buena", async () => {
      usar({ principal: "master" });
      const m = await owner();
      await conectar(m);
      gh.poner("docs/hub/config.yml", "clave: [rota\n");
      await sincronizar(await contextoDe("glender222", "pagos-app", m, "ui"));
      const c = await cargar(m);
      expect(c.invalidos).toEqual(["docs/hub/config.yml"]);
      expect(c.proyecto.datos.config.rama_base).toBe("master");
    });

    it("encuentra todos los repos con permiso de escritura, no solo los 100 más recientes", async () => {
      gh.cuenta.push(
        ...Array.from({ length: 145 }, (_, i) => ({ full_name: `glender222/repo-${i}`, private: i % 2 === 0 })),
        { full_name: "glender222/archivado", archived: true },
        { full_name: "ana/solo-lectura", permissions: { push: false } },
      );
      const repos = await reposDisponibles(token);
      expect(repos).toHaveLength(146);
      expect(repos.at(-1)).toEqual({ completo: "glender222/repo-144", privado: true });
    });

    it("al revisar un repo dice si ya está conectado y de quién es, sin distinguir mayúsculas", async () => {
      const m = await owner();
      const ana = await registrarIngreso({ githubId: 2, handle: "ana", nombre: "Ana", avatarUrl: null });
      const revisar = async (miembroId: number, repo = "GLENDER222/Pagos-App") =>
        (await revisarRepo({ miembroId, repo, tokenCifrado: token })).proyecto;
      expect(await revisar(m.id, REPO)).toBeNull();
      await conectar(m);
      gh.info.name = "Pagos-App"; // cambio de mayúsculas en GitHub
      expect(await revisar(m.id, REPO)).toEqual({ owner: "glender222", soyMiembro: true });
      expect(await revisar(ana.id, REPO)).toEqual({ owner: "glender222", soyMiembro: false });
    });

    it("el selector lista solo mis proyectos, por nombre", async () => {
      const m = await owner();
      const ana = await registrarIngreso({ githubId: 2, handle: "ana", nombre: "Ana", avatarUrl: null });
      await conectar(m);
      for (const [miembro, repo] of [
        [m, "api"],
        [ana, "ajeno"],
      ] as const) {
        server.use(...githubFalso(miembro.handle, repo).handlers);
        const completo = `${miembro.handle}/${repo}`;
        await crearProyecto({ miembro, repo: completo, clave: "API", plan: "team", tokenCifrado: token });
      }
      expect(await proyectosDe(m.id)).toEqual([
        { owner: "glender222", repo: "api" },
        { owner: "glender222", repo: "pagos-app" },
      ]);
      expect(await proyectosDe(ana.id)).toEqual([{ owner: "ana", repo: "ajeno" }]);
    });
  });

  describe("HU-25 · crear un repo nuevo", () => {
    let creados: ReturnType<typeof creacionDeRepos>["creados"];
    beforeEach(() => {
      const cuenta = creacionDeRepos(gh);
      creados = cuenta.creados;
      server.use(...gh.handlers, ...cuenta.handlers);
    });

    type Datos = Partial<Parameters<typeof crearRepoYProyecto>[0]>;
    const crear = (miembro: { id: number; handle: string }, datos: Datos = {}) =>
      crearRepoYProyecto({
        miembro,
        nombre: "mi-app",
        privado: true,
        clave: "MIA",
        plan: "gratis",
        tokenCifrado: token,
        ...datos,
      });

    it.each([true, false])("privado %s: crea el repo, AGENTS.md y la rama hub, en ese orden", async (privado) => {
      const m = await owner();
      const r = await crear(m, { nombre: "Mi app", privado });
      expect(r).toMatchObject({ owner: "glender222", nombre: "Mi-app" });
      expect(r.conexion).toMatchObject({
        repoNuevo: { privado },
        clave: "MIA",
        ramaBase: "main",
        hub: "creada",
        agents: { modo: "escrito" },
        sync: { ramas: 0 },
      });
      const repo = creados.get("Mi-app")!;
      expect(repo.info.private).toBe(privado);
      // La rama hub es huérfana: su commit no tiene padres.
      expect(repo.commits.map((c) => [c.rama, c.ruta, c.padres])).toEqual([
        ["main", "AGENTS.md", undefined],
        ["hub", "docs/hub/config.yml", []],
      ]);
      const c = await cargarProyecto("glender222", "Mi-app", m);
      expect(c).toMatchObject({ errorSync: null, invalidos: [], externas: [], rol: "owner" });
    });

    it("sin cupo, sin nombre o con una clave inválida no llega a llamar a GitHub", async () => {
      const m = await owner();
      await crear(m, { nombre: "primero" });
      server.resetHandlers(); // sin GitHub falso, cualquier llamada falla de otra forma
      await expect(crear(m)).rejects.toMatchObject({ code: "NOT_ALLOWED", detalle: { limite: "proyectos" } });
      await expect(crear(m, { plan: "team", nombre: " ¿? " })).rejects.toMatchObject({ code: "VALIDATION" });
      await expect(crear(m, { plan: "team", clave: "1" })).rejects.toMatchObject({ code: "VALIDATION" });
      expect([...creados.keys()]).toEqual(["primero"]);
      expect(await proyectosDe(m.id)).toEqual([{ owner: "glender222", repo: "primero" }]);
    });

    it("con el nombre en uso lo dice, no crea nada y deja conectar ese repo", async () => {
      const m = await owner();
      await expect(crear(m, { nombre: "Pagos-App" })).rejects.toMatchObject({
        code: "CONFLICT",
        message: "Ya tienes un repo `glender222/Pagos-App`. Elige otro nombre o conecta ese.",
        detalle: { repo: "glender222/Pagos-App" },
      });
      expect(creados.size).toBe(0);
      expect(gh.commits).toEqual([]);
      expect(await proyectosDe(m.id)).toEqual([]);
    });

    it.each([
      ["el primer commit", "put", "contents/AGENTS.md", "escrito"],
      ["la rama hub", "post", "git/refs", "al_dia"],
    ] as const)("si falla %s, el repo se termina de conectar como existente", async (_, metodo, ruta, agents) => {
      const falla = () => HttpResponse.json({ message: "Repository rule violations found" }, { status: 403 });
      server.use(http[metodo](`https://api.github.com/repos/glender222/mi-app/${ruta}`, falla, { once: true }));
      const m = await owner();
      await expect(crear(m)).rejects.toMatchObject({
        code: "CONFLICT",
        message:
          "Se creó `glender222/mi-app`, pero no se terminó de conectar. " +
          "GitHub respondió: Repository rule violations found.",
        detalle: { repo: "glender222/mi-app" },
      });
      expect(await proyectosDe(m.id)).toEqual([]);

      const repo = { repo: "glender222/mi-app", tokenCifrado: token };
      expect(bloqueoDe(await revisarRepo({ miembroId: m.id, ...repo }))).toBeNull();
      const { conexion } = await crearProyecto({ miembro: m, clave: "MIA", plan: "gratis", ...repo });
      expect(conexion).toMatchObject({ repoNuevo: null, hub: "creada", agents: { modo: agents }, sync: { ramas: 0 } });
      expect(creados.get("mi-app")!.commits.map((c) => [c.rama, c.ruta])).toEqual([
        ["main", "AGENTS.md"],
        ["hub", "docs/hub/config.yml"],
      ]);
    });
  });
});
