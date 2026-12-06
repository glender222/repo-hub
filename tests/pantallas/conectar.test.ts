/** HU-24 · Cambiar de proyecto y conectar un repo que ya tiene trabajo. */
import { beforeAll, describe, expect, it } from "vitest";
import { bloqueAgentes } from "@/domain/agents-md";
import { proyectosDe } from "@/services/miembros";
import { crearProyecto } from "@/services/proyectos";
import { buscar, texto, type Nodo } from "./html";
import { abrir, accionesPrimarias, enviar, tokenCifrado, type Sesion } from "./navegador";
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
    const repos = buscar(seccion(pantalla, "Repositorios de GitHub"), de("li")).map(texto);
    expect(repos).toEqual([
      "glender222/pagos-appprivado",
      "glender222/api-legadopúblico",
      "glender222/sitioprivado",
      "glender222/sin-baseprivado",
    ]);
    expect(texto(pantalla)).not.toContain("Qué va a pasar");
    // Una organización puede tener que autorizar a Repo Hub para que sus repos aparezcan.
    expect(hrefs(pantalla)).toContain("https://github.com/settings/connections/applications/prueba");
  });

  it("antes de conectar se ve su rama base y qué se va a escribir", async () => {
    const pantalla = await nuevo("api-legado");
    expect(buscar(pantalla, de("option")).map(texto)).toEqual(["master", "develop", "gh-pages"]);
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
  const formulario = async () =>
    buscar(await abrir(ruta, owner), (n) => n.etiqueta === "form" && texto(n).includes("Crear proyecto"))[0]!;

  it("sin cupo o con una clave inválida lo dice y no conecta nada", async () => {
    const datos = { clave: "API", rama_base: "master" };
    const sinCupo = await enviar(ruta, await formulario(), datos, owner);
    expect(buscar(sinCupo, (n) => n.atributos.role === "alert").map(texto)).toEqual([
      expect.stringContaining("plan Gratis"),
    ]);
    const invalida = await enviar(ruta, await formulario(), { ...datos, clave: "1", plan: "team" }, owner);
    expect(texto(invalida)).toContain("La clave va en mayúsculas, empieza con letra y tiene de 2 a 10 caracteres");
    expect((await proyectosDe(owner.id)).map((p) => p.repo)).toEqual(["pagos-app", "sin-base"]);
  });

  it("al terminar dice qué se hizo, con links, y da el bloque que falta pegar", async () => {
    const datos = { clave: "API", rama_base: "master", plan: "team" };
    const listo = await enviar(ruta, await formulario(), datos, owner);
    expect(buscar(listo, de("h1")).map(texto)).toEqual(["Listo"]);
    expect(buscar(listo, de("li")).map(texto)).toEqual([
      expect.stringContaining("Rama hub creada, con la clave API y la rama base master"),
      expect.stringContaining("master está protegida, así que Repo Hub no escribió en ella"),
      expect.stringContaining("Primera sincronización"),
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
    expect(accionesPrimarias(await abrir("/p/glender222/api-legado", owner))).toEqual(["Nuevo ítem"]);
  });
});

describe("si la primera sincronización falló", () => {
  it.each(["", "/ajustes"])("el proyecto abre%s con el motivo y un botón para reintentar", async (ruta) => {
    const pantalla = await abrir(`/p/glender222/sin-base${ruta}`, owner);
    const aviso = buscar(pantalla, (n) => n.atributos.role === "alert");
    expect(aviso.map(texto)).toEqual([
      "Este proyecto todavía no se pudo sincronizar. La rama base develop no existe en glender222/sin-base. " +
        "El owner puede elegir otra en Ajustes.Reintentar",
    ]);
  });

  it("Ajustes deja cambiar la rama base", async () => {
    const pantalla = await abrir("/p/glender222/sin-base/ajustes", owner);
    expect(buscar(pantalla, (n) => n.atributos.id === "rama-base")[0]!.atributos.value).toBe("develop");
  });
});
