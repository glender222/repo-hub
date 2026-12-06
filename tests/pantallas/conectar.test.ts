/** HU-24 y HU-25 · Cambiar de proyecto, conectar un repo que ya tiene trabajo y crear uno nuevo. */
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { getDb } from "@/adapters/db/client";
import { membresias, proyectos } from "@/adapters/db/schema";
import { bloqueAgentes } from "@/domain/agents-md";
import { proyectosDe, registrarIngreso } from "@/services/miembros";
import { crearProyecto } from "@/services/proyectos";
import { buscar, texto, type Nodo } from "./html";
import { abrir, accionesPrimarias, campos, enviar, tokenCifrado, type Sesion } from "./navegador";
import { proyectoReal } from "./proyecto";

const GH = "https://github.com/glender222";
let owner: Sesion;

beforeAll(async () => {
  owner = { ...(await proyectoReal()).owner, repoToken: tokenCifrado() };
  const datos = { miembro: owner, clave: "SIN", plan: "team" as const, tokenCifrado: tokenCifrado() };
  await crearProyecto({ ...datos, repo: "glender222/sin-base" });
});

const de = (etiqueta: string) => (n: Nodo) => n.etiqueta === etiqueta;
const hrefs = (n: Nodo) => buscar(n, de("a")).map((a) => a.atributos.href);
const seccion = (n: Nodo, titulo: string) => buscar(n, (x) => x.atributos["aria-label"] === titulo)[0]!;
const pestana = (n: Nodo) => buscar(n, (x) => x.atributos["aria-pressed"] === "true").map(texto);
const alertas = (n: Nodo) => buscar(n, (x) => x.atributos.role === "alert").map(texto);
const formulario = async (ruta: string) =>
  buscar(await abrir(ruta, owner), (n) => n.etiqueta === "form" && texto(n).includes("Crear proyecto"))[0]!;

describe("selector de proyecto", () => {
  const selector = (n: Nodo) => buscar(n, (x) => x.atributos.id === "selector")[0];

  it.each(["", "/equipo", "/sin-vincular", "/onboarding", "/ajustes", "/items/PAY-1"])(
    "está en %s: mis proyectos, conectar otro repo y salir",
    async (ruta) => {
      const pantalla = await abrir(`/p/glender222/pagos-app${ruta}`, owner);
      const menu = selector(pantalla)!;
      expect(menu.atributos.popover).toBe("auto"); // se cierra con Esc o con un clic fuera
      expect(buscar(pantalla, (n) => n.atributos.popovertarget === "selector")).toHaveLength(1);
      expect(hrefs(menu)).toEqual(["/p/glender222/pagos-app", "/p/glender222/sin-base", "/nuevo"]);
      const actual = buscar(menu, (n) => n.atributos["aria-current"] === "true");
      expect(actual.map(texto)).toEqual(["glender222/pagos-app"]);
      expect(texto(menu)).toContain("Conectar otro repo");
      expect(texto(buscar(menu, de("form"))[0]!)).toBe("Salir");
    },
  );

  it("la demo no lo tiene", async () => {
    expect(selector(await abrir("/demo"))).toBeUndefined();
  });
});

describe("elegir un repo", () => {
  const nuevo = (repo?: string) => abrir(`/nuevo${repo ? `?repo=glender222/${repo}` : ""}`, owner);

  it("ninguno viene elegido: solo la lista, con su visibilidad", async () => {
    const pantalla = await nuevo();
    expect(pestana(pantalla)).toEqual(["Existente"]);
    const repos = buscar(seccion(pantalla, "Repositorios de GitHub"), de("li")).map(texto);
    expect(repos).toEqual([
      "glender222/pagos-appprivado",
      "glender222/api-legadopúblico",
      "glender222/tiendaprivado",
      "glender222/sitioprivado",
      "glender222/sin-baseprivado",
    ]);
    expect(texto(pantalla)).not.toContain("Qué va a pasar");
    // Una organización puede tener que autorizar a Repo Hub para que sus repos aparezcan.
    expect(hrefs(pantalla)).toContain("https://github.com/settings/connections/applications/prueba");
  });

  it("antes de conectar se ve su rama base y qué se va a escribir", async () => {
    const pantalla = await nuevo("api-legado");
    expect(buscar(pantalla, de("option")).map(texto)).toEqual(["master", "develop", "feat/login", "gh-pages"]);
    expect(buscar(pantalla, (n) => n.atributos.name === "clave")[0]!.atributos.value).toBe("API");
    expect(buscar(seccion(pantalla, "Qué va a pasar"), de("li")).map(texto)).toEqual([
      expect.stringContaining(
        "Se crea la rama hub, sin código: solo docs/hub/, donde vive el plan. El repo es público",
      ),
      expect.stringContaining("master está protegida, así que Repo Hub no escribe en ella"),
      expect.stringContaining("Primera sincronización"),
    ]);
    // El proyecto del plan Gratis ya está usado.
    expect(texto(pantalla)).toContain("Llegaste al límite del plan Gratis");
  });

  it.each([
    ["pagos-app", "ya está conectado y eres parte del proyecto", "/p/glender222/pagos-app", ["Abrir el proyecto"]],
    ["sitio", "ya tiene una rama hub que no es de Repo Hub", `${GH}/sitio/tree/hub`, []],
    ["no-existe", "No existe glender222/no-existe o no tienes acceso", "/", []],
  ])("%s no se puede conectar y dice por qué", async (repo, motivo, link, primarias) => {
    const pantalla = await nuevo(repo);
    expect(texto(pantalla)).toContain(motivo);
    expect(hrefs(pantalla)).toContain(link);
    expect(accionesPrimarias(pantalla)).toEqual(primarias);
    expect(texto(pantalla)).not.toContain("Qué va a pasar");
  });
});

describe("conectar", () => {
  const ruta = "/nuevo?repo=glender222/api-legado";

  it("sin cupo o con una clave inválida lo dice y no conecta nada", async () => {
    const sinCupo = await enviar(ruta, await formulario(ruta), {}, owner);
    expect(alertas(sinCupo)).toEqual([expect.stringContaining("plan Gratis")]);
    const invalida = await enviar(ruta, await formulario(ruta), { clave: "1", plan: "team" }, owner);
    expect(alertas(invalida)).toEqual(["La clave va en mayúsculas, empieza con letra y tiene de 2 a 10 caracteres"]);
    expect((await proyectosDe(owner.id)).map((p) => p.repo)).toEqual(["pagos-app", "sin-base"]);
  });

  it("al terminar dice qué se hizo, con links, y da el bloque que falta pegar", async () => {
    const listo = await enviar(ruta, await formulario(ruta), { plan: "team" }, owner);
    expect(buscar(listo, de("h1")).map(texto)).toEqual(["Listo"]);
    expect(buscar(listo, de("li")).map(texto)).toEqual([
      expect.stringContaining("Rama hub creada, con la clave API y la rama base master"),
      expect.stringContaining("master está protegida, así que Repo Hub no escribió en ella"),
      expect.stringContaining("Primera sincronización: 1 rama activa"),
    ]);
    expect(hrefs(listo)).toEqual(
      expect.arrayContaining([
        `${GH}/api-legado`,
        `${GH}/api-legado/tree/hub`,
        `${GH}/api-legado/new/master?filename=AGENTS.md`,
        "/p/glender222/api-legado",
      ]),
    );
    expect(texto(listo)).toContain(bloqueAgentes("API").replace(/\s+/g, " "));
    expect(buscar(listo, (n) => n.atributos["aria-label"] === "Copiar el bloque de AGENTS.md")).toHaveLength(1);
    expect(accionesPrimarias(listo)).toEqual(["Abrir el tablero"]);
  });

  it("con otra rama base, el bloque va en ella y la principal no cuenta como rama activa", async () => {
    const tienda = "/nuevo?repo=glender222/tienda";
    const listo = await enviar(tienda, await formulario(tienda), { rama_base: "develop", plan: "team" }, owner);
    expect(buscar(listo, de("li")).map(texto)).toEqual([
      expect.stringContaining("Rama hub creada, con la clave TIE y la rama base develop"),
      expect.stringContaining("Bloque de Repo Hub escrito en AGENTS.md de develop"),
      expect.stringContaining("Primera sincronización: todavía no hay ramas activas"),
    ]);
    expect(hrefs(listo)).toContain(`${GH}/tienda/blob/develop/AGENTS.md`);
  });
});

describe("crear un repo", () => {
  const ruta = "/nuevo?crear=Mi%20App";

  it("con el nombre se ve cómo va a quedar y qué va a pasar; privado, salvo que se cambie", async () => {
    const pantalla = await abrir(ruta, owner);
    expect(pestana(pantalla)).toEqual(["Nuevo"]);
    expect(texto(seccion(pantalla, "Repositorio"))).toContain("Se va a llamar Mi-App");
    expect(Object.fromEntries(campos(await formulario(ruta)))).toMatchObject({
      nombre: "Mi App",
      visibilidad: "privado",
      clave: "MIA",
    });
    expect(buscar(seccion(pantalla, "Qué va a pasar"), de("li")).map(texto)).toEqual([
      expect.stringContaining("Se crea glender222/Mi-App, privado, en tu cuenta de GitHub"),
      expect.stringContaining("Primer commit: AGENTS.md"),
      expect.stringContaining("Se crea la rama hub"),
    ]);
    expect(accionesPrimarias(pantalla)).toEqual(["Crear proyecto"]);
    // En una organización se crea en GitHub y se conecta como existente.
    expect(hrefs(pantalla)).toContain("https://github.com/new?name=Mi-App&visibility=private");
  });

  it("sin nombre todavía no hay nada que crear", async () => {
    const pantalla = await abrir("/nuevo?crear=", owner);
    expect(pestana(pantalla)).toEqual(["Nuevo"]);
    expect(texto(pantalla)).not.toContain("Qué va a pasar");
    expect(accionesPrimarias(pantalla)).toEqual([]);
  });

  it("sin cupo lo dice; con el nombre en uso, ofrece conectar ese repo", async () => {
    expect(alertas(await enviar(ruta, await formulario(ruta), {}, owner))).toEqual([
      expect.stringContaining("plan Gratis"),
    ]);
    const enUso = await enviar(ruta, await formulario(ruta), { nombre: "sitio", plan: "team" }, owner);
    expect(alertas(enUso)).toEqual(["Ya tienes un repo glender222/sitio. Elige otro nombre o conecta ese."]);
    expect(buscar(enUso, (n) => n.atributos.href === "/nuevo?repo=glender222/sitio").map(texto)).toEqual([
      "Conectar ese repo",
    ]);
    expect((await proyectosDe(owner.id)).map((p) => p.repo)).not.toContain("Mi-App");
    expect(texto(await abrir("/nuevo", owner))).not.toContain("Mi-App");
  });

  it("al terminar dice qué se hizo, con links, y el repo ya está entre los existentes", async () => {
    const listo = await enviar(ruta, await formulario(ruta), { plan: "team" }, owner);
    expect(buscar(listo, de("h1")).map(texto)).toEqual(["Listo"]);
    expect(buscar(listo, de("li")).map(texto)).toEqual([
      "Repo privado creado en tu cuenta.",
      expect.stringContaining("Rama hub creada, con la clave MIA y la rama base main"),
      expect.stringContaining("Bloque de Repo Hub escrito en AGENTS.md de main"),
      expect.stringContaining("Primera sincronización: todavía no hay ramas activas"),
    ]);
    expect(hrefs(listo)).toEqual(
      expect.arrayContaining([`${GH}/Mi-App`, `${GH}/Mi-App/tree/hub`, `${GH}/Mi-App/blob/main/AGENTS.md`]),
    );
    expect(accionesPrimarias(listo)).toEqual(["Abrir el tablero"]);
    expect(texto(seccion(await abrir("/nuevo", owner), "Repositorios de GitHub"))).toContain("glender222/Mi-App");
  });
});

describe("tablero sin ítems", () => {
  const empezar = (n: Nodo) => buscar(n, (x) => x.atributos["aria-labelledby"] === "t-empezar")[0];

  it("dice por dónde empezar, con una sola acción primaria y links que llegan", async () => {
    const base = "/p/glender222/Mi-App";
    const pantalla = await abrir(base, owner);
    const pasos = empezar(pantalla)!;
    expect(buscar(pasos, de("h3")).map(texto)).toEqual([
      "Crea el primer ítem",
      "Conecta tu agente",
      "Invita al equipo",
    ]);
    expect(accionesPrimarias(pantalla)).toEqual(["Nuevo ítem"]);
    expect(accionesPrimarias(pasos)).toEqual(["Nuevo ítem"]);
    expect(hrefs(pasos)).toEqual([`${base}/ajustes#mi-agente`, `${base}/ajustes#equipo`]);
    expect(seccion(pantalla, "Columnas del tablero")).toBeUndefined();
    const ajustes = await abrir(`${base}/ajustes`, owner);
    const en = (id: string) => buscar(ajustes, (n) => n.atributos.id === id).map((n) => texto(buscar(n, de("h2"))[0]!));
    expect([en("mi-agente"), en("equipo")]).toEqual([["Mi agente"], ["Equipo"]]);
  });

  it("si el repo ya tenía trabajo en marcha, ofrece empezar por sus ramas", async () => {
    const pasos = empezar(await abrir("/p/glender222/api-legado", owner))!;
    const ramas = buscar(pasos, (n) => n.atributos.href === "/p/glender222/api-legado/sin-vincular");
    expect(ramas.map(texto)).toEqual(["1 rama sin ítem"]);
  });

  it("solo el owner ve cómo invitar", async () => {
    const ana = await registrarIngreso({ githubId: 2, handle: "ana", nombre: "Ana", avatarUrl: null });
    const [p] = await getDb().select().from(proyectos).where(eq(proyectos.repoNombre, "Mi-App"));
    await getDb().insert(membresias).values({ proyectoId: p!.id, miembroId: ana.id });
    const pasos = empezar(await abrir("/p/glender222/Mi-App", ana))!;
    expect(buscar(pasos, de("h3")).map(texto)).toEqual(["Crea el primer ítem", "Conecta tu agente"]);
  });

  it("con ítems, o si nunca se pudo sincronizar, se ven las columnas", async () => {
    for (const repo of ["pagos-app", "sin-base"]) {
      const pantalla = await abrir(`/p/glender222/${repo}`, owner);
      expect(empezar(pantalla)).toBeUndefined();
      expect(seccion(pantalla, "Columnas del tablero")).toBeDefined();
      expect(accionesPrimarias(pantalla)).toEqual(["Nuevo ítem"]);
    }
  });
});

describe("si la primera sincronización falló", () => {
  it.each(["", "/ajustes"])("el proyecto abre%s con el motivo y un botón para reintentar", async (ruta) => {
    const pantalla = await abrir(`/p/glender222/sin-base${ruta}`, owner);
    expect(alertas(pantalla)).toEqual([
      "Este proyecto todavía no se pudo sincronizar. La rama base develop no existe en glender222/sin-base. " +
        "El owner puede elegir otra en Ajustes.Reintentar",
    ]);
  });

  it("Ajustes deja cambiar la rama base", async () => {
    const pantalla = await abrir("/p/glender222/sin-base/ajustes", owner);
    expect(buscar(pantalla, (n) => n.atributos.id === "rama-base")[0]!.atributos.value).toBe("develop");
  });
});
