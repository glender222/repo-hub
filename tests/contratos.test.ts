import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  ArchivoInvalido,
  escribirConfig,
  escribirDecision,
  escribirItem,
  leerConfig,
  leerDecision,
  leerItem,
} from "@/domain/markdown";
import {
  Alerta,
  CambiosItem,
  Cruce,
  Item,
  Onboarding,
  claveDeAlerta,
  problemasDeDependencias,
  toolInputs,
  type Item as ItemT,
} from "@/domain/schemas";

const HUB = join(__dirname, "../src/demo/hub/docs/hub");
const leer = (ruta: string) => readFileSync(join(HUB, ruta), "utf8");

describe("archivos de ejemplo de la rama hub", () => {
  it.each(readdirSync(join(HUB, "items")))("el ítem %s cumple el esquema y sobrevive ida y vuelta", (archivo) => {
    const item = leerItem(leer(`items/${archivo}`), archivo);
    expect(`${item.id}.md`).toBe(archivo);
    expect(leerItem(escribirItem(item))).toEqual(item);
  });

  it.each(readdirSync(join(HUB, "decisions")))(
    "la decisión %s cumple el esquema y sobrevive ida y vuelta",
    (archivo) => {
      const dec = leerDecision(leer(`decisions/${archivo}`), archivo);
      expect(`${dec.id}.md`).toBe(archivo);
      expect(leerDecision(escribirDecision(dec))).toEqual(dec);
    },
  );

  it("PAY-12 tiene las tareas de la demo", () => {
    const item = leerItem(leer("items/PAY-12.md"));
    expect(item.modulos).toEqual(["src/payments", "src/checkout"]);
    expect(item.tareas.map((t) => [t.id, t.asignado, t.depende_de])).toEqual([
      ["T1", "ana", null],
      ["T2", null, "T1"],
      ["T3", "beto", null],
    ]);
  });

  it("DEC-3 pertenece a PAY-12 y separa contexto y decisión", () => {
    const dec = leerDecision(leer("decisions/DEC-3.md"));
    expect(dec).toMatchObject({ item: "PAY-12", autor: "beto", fecha: "2026-12-05" });
    expect(dec.contexto).toMatch(/^Consultar el estado/);
    expect(dec.contexto).not.toMatch(/## /);
    expect(dec.decision).toMatch(/webhook/);
  });

  it("config.yml cumple el esquema y aplica valores por defecto", () => {
    const config = leerConfig(leer("config.yml"));
    expect(config).toMatchObject({ clave: "PAY", rama_base: "main", dias_actividad: 30 });
    expect(leerConfig(escribirConfig(config))).toEqual(config);
    expect(leerConfig("clave: ABC\n")).toEqual({
      clave: "ABC",
      rama_base: "main",
      ramas_ignoradas: [],
      archivos_ignorados: [],
      dias_actividad: 30,
    });
  });
});

describe("un .md que no cumple el esquema no se lee ni se escribe", () => {
  const base = leerItem(leer("items/PAY-12.md"));

  it("rechaza frontmatter ausente o campos desconocidos", () => {
    expect(() => leerItem("sin frontmatter")).toThrow(ArchivoInvalido);
    const conExtra = leer("items/PAY-12.md").replace("estado: en_curso", "estado: en_curso\nprioridad: alta");
    expect(() => leerItem(conExtra)).toThrow(/prioridad/);
  });

  it("rechaza estados y tipos fuera del contrato", () => {
    expect(() => leerItem(leer("items/PAY-12.md").replace("estado: en_curso", "estado: bloqueado"))).toThrow(
      ArchivoInvalido,
    );
    expect(() => escribirItem({ ...base, tipo: "epic" as ItemT["tipo"] })).toThrow(ArchivoInvalido);
  });

  it("rechaza módulos con barra final o ..", () => {
    expect(() => escribirItem({ ...base, modulos: ["src/payments/"] })).toThrow(ArchivoInvalido);
    expect(() => escribirItem({ ...base, modulos: ["../secreto"] })).toThrow(ArchivoInvalido);
  });
});

describe("depende_de", () => {
  const t = (id: string, depende_de: string | null) => ({ id, depende_de });

  it.each([
    ["sin dependencias", [t("T1", null), t("T2", null)], []],
    ["dependencia válida", [t("T1", null), t("T2", "T1")], []],
    ["cadena válida", [t("T1", null), t("T2", "T1"), t("T3", "T2")], []],
    ["apunta a sí misma", [t("T1", "T1")], ["La tarea T1 no puede depender de sí misma"]],
    ["apunta a una tarea que no existe", [t("T1", "T9")], ["La tarea T1 depende de T9, que no existe en el ítem"]],
    ["ciclo de dos", [t("T1", "T2"), t("T2", "T1")], ["Las dependencias forman un ciclo: T1, T2"]],
    [
      "ciclo de tres",
      [t("T1", "T3"), t("T2", "T1"), t("T3", "T2"), t("T4", "T1")],
      ["Las dependencias forman un ciclo: T1, T2, T3"],
    ],
    ["IDs repetidos", [t("T1", null), t("T1", null)], ["La tarea T1 está repetida"]],
  ])("%s", (_caso, tareas, esperado) => {
    expect(problemasDeDependencias(tareas)).toEqual(esperado);
  });

  it("el esquema de Item rechaza un ciclo", () => {
    const base = leerItem(leer("items/PAY-12.md"));
    const tareas = base.tareas.map((x) => (x.id === "T1" ? { ...x, depende_de: "T2" } : x));
    expect(Item.safeParse({ ...base, tareas }).success).toBe(false);
  });
});

describe("update_item solo edita los campos permitidos", () => {
  it.each([["titulo"], ["tipo"], ["estado"], ["owner"], ["modulos"], ["descripcion"]])("acepta %s", (campo) => {
    const valores: Record<string, unknown> = {
      titulo: "Nuevo",
      tipo: "bug",
      estado: "hecha",
      owner: "ana",
      modulos: ["src/x"],
      descripcion: "",
    };
    expect(CambiosItem.safeParse({ [campo]: valores[campo] }).success).toBe(true);
  });

  it.each([["id"], ["tareas"], ["ramas_vinculadas"]])("rechaza %s", (campo) => {
    expect(CambiosItem.safeParse({ [campo]: [] }).success).toBe(false);
  });

  it("rechaza cambios vacíos", () => {
    expect(CambiosItem.safeParse({}).success).toBe(false);
  });
});

describe("Cruce y Alerta", () => {
  it("solapamiento_plan no lleva rama ni archivos", () => {
    const ok = {
      tipo: "solapamiento_plan",
      item_afectado: "PAY-13",
      modulos: ["src/checkout"],
      archivos: [],
      motivo: "m",
    };
    expect(Cruce.safeParse(ok).success).toBe(true);
    expect(Cruce.safeParse({ ...ok, rama: "x" }).success).toBe(false);
    expect(Cruce.safeParse({ ...ok, archivos: ["src/checkout/a.ts"] }).success).toBe(false);
  });

  it("sin_item y fuera_del_plan necesitan la rama", () => {
    const c = {
      tipo: "sin_item",
      item_afectado: "PAY-12",
      modulos: ["src/checkout"],
      archivos: ["src/checkout/total.ts"],
      motivo: "m",
    };
    expect(Cruce.safeParse(c).success).toBe(false);
    expect(Cruce.safeParse({ ...c, rama: "hotfix/checkout-fix" }).success).toBe(true);
  });

  it("una alerta de cruce lleva el cruce y se recuerda por (tipo, rama, ítem)", () => {
    const cruce = {
      tipo: "sin_item" as const,
      rama: "hotfix/checkout-fix",
      item_afectado: "PAY-12",
      modulos: ["src/checkout"],
      archivos: ["src/checkout/total.ts"],
      motivo: "m",
    };
    const alerta = { id: "a1", tipo: "cruce", estado: "abierta", cruce, creada: "2026-12-06T09:00:00-05:00" };
    expect(Alerta.safeParse(alerta).success).toBe(true);
    expect(Alerta.safeParse({ ...alerta, cruce: undefined }).success).toBe(false);
    expect(claveDeAlerta(Alerta.parse(alerta))).toBe("cruce|hotfix/checkout-fix|PAY-12");
  });

  it("una alerta de edición externa lleva el commit", () => {
    const a = { id: "a2", tipo: "edicion_externa", estado: "abierta", creada: "2026-12-06T09:00:00Z" };
    expect(Alerta.safeParse(a).success).toBe(false);
    const conCommit = { ...a, commit: { sha: "abc1234", autor: "mallory", archivos: ["docs/hub/items/PAY-12.md"] } };
    expect(claveDeAlerta(Alerta.parse(conCommit))).toBe("edicion_externa|abc1234|");
  });
});

describe("Onboarding", () => {
  it("acepta la forma del contrato", () => {
    const o = {
      que_se_construye: [{ item_id: "PAY-12", resumen: "Pagos con Yape" }],
      decisiones: [{ decision_id: "DEC-3", por_que_importa: "Define cómo se confirma un pago" }],
      a_quien_preguntar: [{ modulo: "src/checkout", miembro: "ana" }],
      por_donde_empezar: [{ texto: "Toma T3 de PAY-11", item_id: "PAY-11" }, { texto: "Lee DEC-3" }],
    };
    expect(Onboarding.safeParse(o).success).toBe(true);
  });
});

describe("tools del MCP", () => {
  it("son las 11 del contrato", () => {
    expect(Object.keys(toolInputs).sort()).toEqual(
      [
        "check_overlap",
        "claim_task",
        "create_item",
        "create_task",
        "get_item",
        "link_branch",
        "list_items",
        "record_decision",
        "release_task",
        "update_item",
        "update_task",
      ].sort(),
    );
  });

  it("el JSON Schema de cada tool no cambia sin que se vea en el PR", () => {
    const esquemas = Object.fromEntries(
      Object.entries(toolInputs).map(([nombre, s]) => [nombre, z.toJSONSchema(s, { io: "input" })]),
    );
    expect(esquemas).toMatchSnapshot();
  });
});
