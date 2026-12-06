/** HU-11: módulos de una rama, ítems que comparten módulos y borrador sin IA. */
import { describe, expect, it } from "vitest";
import { vincularRama } from "@/domain/operaciones";
import type { Item } from "@/domain/schemas";
import { borradorDesdeRama, itemsQueComparten, modulosDeArchivos } from "@/domain/sin-vincular";

const item = (id: string, modulos: string[], estado: Item["estado"] = "en_curso"): Item => ({
  id,
  tipo: "feature",
  titulo: id,
  estado,
  owner: "ana",
  modulos,
  tareas: [],
  ramas_vinculadas: [],
  descripcion: "",
});

describe("modulosDeArchivos", () => {
  it("usa la carpeta de dos niveles; los de la raíz no cuentan", () => {
    expect(modulosDeArchivos(["src/checkout/total.ts", "src/checkout/a/b.ts", "lib/x.ts", "README.md"])).toEqual([
      "lib",
      "src/checkout",
    ]);
  });
});

describe("itemsQueComparten", () => {
  it("sugiere los ítems activos que declaran esos módulos, el que más archivos toca primero", () => {
    const items = [
      item("PAY-12", ["src/payments", "src/checkout"]),
      item("PAY-13", ["src/checkout"], "propuesta"),
      item("PAY-8", ["src/checkout"], "hecha"),
      item("PAY-14", ["src/sdk"]),
    ];
    const r = itemsQueComparten(["src/checkout/total.ts", "src/payments/a.ts"], items);
    expect(r.map((x) => [x.item.id, x.modulos])).toEqual([
      ["PAY-12", ["src/payments", "src/checkout"]],
      ["PAY-13", ["src/checkout"]],
    ]);
  });

  it("no confunde carpetas con prefijo común (src/checkout-v2 no es src/checkout)", () => {
    expect(itemsQueComparten(["src/checkout-v2/a.ts"], [item("PAY-1", ["src/checkout"])])).toEqual([]);
  });
});

describe("borradorDesdeRama", () => {
  const rama = (nombre: string, pr: { titulo: string } | null = null) => ({
    nombre,
    autor: "clara",
    archivos: ["src/checkout/total.ts", "src/checkout/b.ts"],
    pr,
  });

  it("título y tipo por el prefijo, módulos de los archivos y dueño el autor", () => {
    expect(borradorDesdeRama(rama("hotfix/checkout-fix"), ["clara", "ana"], "ana")).toEqual({
      titulo: "Checkout fix",
      tipo: "bug",
      prefijo: "hotfix/",
      modulos: ["src/checkout"],
      owner: "clara",
    });
  });

  it("sin prefijo conocido es feature; si el autor no es del equipo, el dueño soy yo", () => {
    const b = borradorDesdeRama(rama("experimento-graphql"), ["ana"], "ana");
    expect(b).toMatchObject({ titulo: "Experimento graphql", tipo: "feature", prefijo: null, owner: "ana" });
  });

  it("si tiene PR, el título sale del PR", () => {
    expect(borradorDesdeRama(rama("chore/logging", { titulo: "Mejoras de logging" }), [], "ana")).toMatchObject({
      titulo: "Mejoras de logging",
      tipo: "chore",
    });
  });
});

describe("vincularRama", () => {
  it("agrega la rama a ramas_vinculadas una sola vez", () => {
    const i = vincularRama(vincularRama(item("PAY-1", ["src/a"]), "hotfix/x"), "hotfix/x");
    expect(i.ramas_vinculadas).toEqual(["hotfix/x"]);
  });
});
