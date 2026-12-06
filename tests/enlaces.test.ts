/** HU-23: a qué página de GitHub lleva cada cosa. */
import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { enlacesGithub, urlCrearRepo } from "@/domain/enlaces";
import { escribirItem, leerItem, lineasDeTareas } from "@/domain/markdown";

const gh = enlacesGithub({ owner: "glender222", nombre: "pagos-app" });
const R = "https://github.com/glender222/pagos-app";
const pr = (estado: "abierto" | "mergeado" | "cerrado") => ({ numero: 4, titulo: "x", estado });

describe("URLs de GitHub", () => {
  it.each([
    ["repo", gh.repo, R],
    ["PR", gh.pr(4), `${R}/pull/4`],
    ["commit", gh.commit("a4f9c12"), `${R}/commit/a4f9c12`],
    ["rama", gh.arbol("main"), `${R}/tree/main`],
    ["carpeta", gh.arbol("hub", "docs/hub/items"), `${R}/tree/hub/docs/hub/items`],
    ["ítem", gh.item("PAY-12"), `${R}/blob/hub/docs/hub/items/PAY-12.md?plain=1`],
    ["historial del ítem", gh.historialItem("PAY-12"), `${R}/commits/hub/docs/hub/items/PAY-12.md`],
    ["decisión", gh.decision("DEC-3"), `${R}/blob/hub/docs/hub/decisions/DEC-3.md?plain=1`],
    ["tarea", gh.tarea("PAY-12", { desde: 11, hasta: 15 }), `${R}/blob/hub/docs/hub/items/PAY-12.md?plain=1#L11-L15`],
    ["tarea sin líneas", gh.tarea("PAY-12"), gh.item("PAY-12")],
    ["archivo de otra rama", gh.archivoEn("main", "AGENTS.md"), `${R}/blob/main/AGENTS.md`],
    ["editar un archivo", gh.editar("release/1.0", "AGENTS.md", true), `${R}/edit/release/1.0/AGENTS.md`],
    ["archivo nuevo", gh.editar("release/1.0", "AGENTS.md", false), `${R}/new/release/1.0?filename=AGENTS.md`],
    [
      "crear un repo",
      urlCrearRepo({ nombre: "mi-app", privado: true }),
      "https://github.com/new?name=mi-app&visibility=private",
    ],
  ])("%s", (_, url, esperada) => {
    expect(url).toBe(esperada);
  });

  it("los nombres con caracteres raros se escapan y conservan las barras", () => {
    expect(gh.rama({ nombre: "fix/a#b?c", pr: null })).toBe(`${R}/tree/fix/a%23b%3Fc`);
    expect(gh.rama({ nombre: "feat/año 100%", pr: null })).toBe(`${R}/tree/feat/a%C3%B1o%20100%25`);
  });

  it("una rama que ya se borró lleva a su PR; si sigue existiendo, a la rama", () => {
    expect(gh.rama({ nombre: "feat/x", pr: pr("mergeado") })).toBe(`${R}/pull/4`);
    expect(gh.rama({ nombre: "feat/x", pr: pr("cerrado") })).toBe(`${R}/pull/4`);
    expect(gh.rama({ nombre: "feat/x", sha: "abc", pr: pr("mergeado") })).toBe(`${R}/tree/feat/x`);
    expect(gh.rama({ nombre: "feat/x", pr: pr("abierto") })).toBe(`${R}/tree/feat/x`);
  });
});

describe("líneas de cada tarea", () => {
  const ITEMS = "src/demo/hub/docs/hub/items";

  it("PAY-12: T1, T2 y T3 ocupan sus 5 líneas", () => {
    const item = leerItem(readFileSync(`${ITEMS}/PAY-12.md`, "utf8"));
    expect(Object.fromEntries(lineasDeTareas(item))).toEqual({
      T1: { desde: 11, hasta: 15 },
      T2: { desde: 16, hasta: 20 },
      T3: { desde: 21, hasta: 25 },
    });
  });

  it.each(readdirSync(ITEMS))("%s: las líneas coinciden con el archivo", (f) => {
    const archivo = readFileSync(`${ITEMS}/${f}`, "utf8").split("\n");
    const item = leerItem(archivo.join("\n"));
    const lineas = lineasDeTareas(item);
    expect([...lineas.keys()]).toEqual(item.tareas.map((t) => t.id));
    for (const t of item.tareas) {
      const { desde, hasta } = lineas.get(t.id)!;
      expect(archivo[desde - 1]).toBe(`  - id: ${t.id}`);
      expect(archivo[desde]).toBe(`    titulo: ${t.titulo}`);
      expect(archivo[hasta - 1]).toMatch(/^ {4}depende_de: /);
    }
  });

  it("no se confunde con un título de varias líneas ni con la descripción", () => {
    const base = leerItem(readFileSync(`${ITEMS}/PAY-12.md`, "utf8"));
    const [t1, t2] = base.tareas;
    const item = { ...base, tareas: [{ ...t1!, titulo: "Uno\n- id: T9" }, t2!], descripcion: "tareas:\n  - id: T8" };
    const texto = escribirItem(item).split("\n");
    const lineas = lineasDeTareas(item);
    expect([...lineas.keys()]).toEqual(["T1", "T2"]);
    expect(texto[lineas.get("T2")!.desde - 1]).toBe("  - id: T2");
    expect(lineas.get("T1")!.hasta).toBe(lineas.get("T2")!.desde - 1);
  });

  it("un ítem sin tareas no tiene líneas", () => {
    const item = leerItem(readFileSync(`${ITEMS}/PAY-12.md`, "utf8"));
    expect(lineasDeTareas({ ...item, tareas: [] }).size).toBe(0);
  });
});
