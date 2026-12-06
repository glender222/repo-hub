/**
 * HU-23 · Todo lo que viene del repo abre GitHub. Si una rama, un PR, una tarea,
 * una decisión o un commit se ve en una pantalla sin link a GitHub, falla.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { proyectoDemo } from "@/demo/cargar";
import { cargarProyecto } from "@/services/lectura";
import { tareasVista, type Proyecto } from "@/domain/vista";
import { buscar, icono, texto, type Nodo } from "./html";
import { abrir, type Sesion } from "./navegador";
import { proyectoReal, REPO } from "./proyecto";

const links = (n: Nodo) => buscar(n, (x) => x.etiqueta === "a");
const deGithub = (n: Nodo) => links(n).filter((a) => a.atributos.href?.startsWith("https://github.com/"));

/** Lo que se ve en la pantalla (por su nombre, título o ID) y la URL a la que tiene que llevar. */
function debenLlevarAGithub(p: Proyecto, pantalla: Nodo): [string, string][] {
  const visible = texto(pantalla);
  const gh = p.enlaces;
  const cosas: [string, string][] = [
    ...p.ramas.map((r): [string, string] => [r.nombre, gh.rama(r)]),
    ...p.ramas.flatMap((r): [string, string][] => (r.pr ? [[`PR #${r.pr.numero}`, gh.pr(r.pr.numero)]] : [])),
    ...p.datos.decisiones.map((d): [string, string] => [d.id, gh.decision(d.id)]),
    ...p.datos.items.flatMap((i) => tareasVista(p, i).map((t): [string, string] => [t.titulo, t.url])),
  ];
  return cosas.filter(([nombre]) => visible.includes(nombre));
}

function revisar(p: Proyecto, pantalla: Nodo) {
  const urls = deGithub(pantalla).map((a) => a.atributos.href);
  for (const [nombre, url] of debenLlevarAGithub(p, pantalla)) expect(urls, `${nombre} sin link`).toContain(url);

  // El repo siempre está a un clic, en la barra lateral.
  expect(urls).toContain(REPO);

  // ↗ y otra pestaña si sale a GitHub; sin ↗ si se queda en Repo Hub.
  const flecha = icono("arrow_outward");
  for (const a of links(pantalla)) {
    const sale = a.atributos.href!.startsWith("https://");
    expect(buscar(a, flecha), texto(a)).toHaveLength(sale ? 1 : 0);
    if (!sale) continue;
    expect(a.atributos).toMatchObject({ target: "_blank", rel: "noreferrer" });
    expect(texto(a)).toContain("abre GitHub");
  }
  expect(buscar(pantalla, flecha)).toHaveLength(links(pantalla).filter((a) => buscar(a, flecha).length).length);
}

describe("la demo", () => {
  const demo = proyectoDemo();

  it.each([
    "",
    "?canceladas=1",
    "/equipo",
    "/sin-vincular",
    "/onboarding",
    "/ajustes",
    ...demo.datos.items.map((i) => `/items/${i.id}`),
  ])("/demo%s", async (ruta) => {
    const pantalla = await abrir(`/demo${ruta}`);
    revisar(demo, pantalla);
    expect(texto(pantalla)).toContain("Ana, Beto y Clara son personas ficticias");
  });

  it("los commits de ejemplo no son links", async () => {
    const pantalla = await abrir("/demo/items/PAY-12");
    expect(texto(pantalla)).toContain("a4f9c12");
    expect(deGithub(pantalla).filter((a) => a.atributos.href!.includes("/commit/"))).toEqual([]);
  });

  it("una tarea abre sus líneas y su PR o rama; sin rama, se copia el nombre sugerido", async () => {
    const pantalla = await abrir("/demo/items/PAY-12");
    const url = (t: string) => deGithub(pantalla).find((a) => texto(a).startsWith(t))?.atributos.href;
    expect(url("T1")).toBe(`${REPO}/blob/hub/docs/hub/items/PAY-12.md?plain=1#L11-L15`);
    expect(url("PR #4")).toBe(`${REPO}/pull/4`);
    expect(url("feat/PAY-12-T3-webhook")).toBe(`${REPO}/tree/feat/PAY-12-T3-webhook`);
    expect(url("Historial")).toBe(`${REPO}/commits/hub/docs/hub/items/PAY-12.md`);
    expect(texto(pantalla)).toContain("Rama sugeridafeat/PAY-12-T2-pantalla-de-pago");
    const copiar = buscar(pantalla, (n) => n.atributos["aria-label"] === "Copiar el nombre de rama de T2");
    expect(copiar).toHaveLength(1);
    // T1 y T3 ya tienen rama: no se sugiere otra.
    expect(texto(pantalla).match(/Rama sugerida/g)).toHaveLength(1);
  });

  it("la tarea libre lo dice con texto y el cruce de una tarjeta lleva ícono y texto", async () => {
    const libre = buscar(await abrir("/demo/items/PAY-11"), (n) => n.etiqueta === "span" && texto(n) === "Libre");
    expect(libre).toHaveLength(1);
    const tarjetas = buscar(await abrir("/demo"), (n) => n.etiqueta === "article");
    const conCruce = tarjetas.filter((t) => buscar(t, icono("warning")).length > 0);
    expect(conCruce.map((t) => texto(t).match(/PAY-\d+/)![0]).sort()).toEqual(["PAY-12", "PAY-13"]);
    for (const t of conCruce) expect(texto(t)).toContain("Cruce");
  });
});

describe("un proyecto real", () => {
  let owner: Sesion;
  let base: string;
  let externo: string;
  let proyecto: Proyecto;

  beforeAll(async () => {
    ({ owner, base, externo } = await proyectoReal());
    proyecto = (await cargarProyecto("glender222", "pagos-app", owner))!.proyecto;
  });

  it.each(["", "/equipo", "/sin-vincular", "/onboarding", "/ajustes", "/items/PAY-1"])("%s", async (ruta) => {
    const pantalla = await abrir(base + ruta, owner);
    revisar(proyecto, pantalla);
    // Los avisos de la rama hub se ven en todas.
    const urls = deGithub(pantalla).map((a) => a.atributos.href);
    expect(urls).toContain(`${REPO}/commit/${externo}`);
    expect(urls).toContain(`${REPO}/blob/hub/docs/hub/items/PAY-2.md?plain=1`);
    expect(texto(pantalla)).toContain("Este archivo de la rama hub no cumple el formato");
  });

  it("cada commit de la actividad abre su página", async () => {
    const urls = deGithub(await abrir(`${base}/items/PAY-1`, owner)).map((a) => a.atributos.href);
    const commits = proyecto.datos.actividad.filter((e) => e.itemId === "PAY-1" && e.sha);
    expect(commits.map((e) => e.accion)).toEqual(expect.arrayContaining(["create_item", "claim_task"]));
    for (const e of commits) expect(urls).toContain(`${REPO}/commit/${e.sha}`);
  });
});
