import { describe, expect, it } from "vitest";
import { agruparPorRama, calcularCruces, crucesDeRama, solapamientosPlan } from "@/domain/cruces";
import { estadoTarea, participantes, resumenTareas } from "@/domain/estados";
import { coincideGlob, modulosTocados, normalizarRuta, perteneceAModulo } from "@/domain/modulos";
import type { Item, Tarea } from "@/domain/schemas";
import { idsEnTexto, itemDeRama } from "@/domain/vinculos";

const tarea = (id: string, extra: Partial<Tarea> = {}): Tarea => ({
  id,
  titulo: `Tarea ${id}`,
  asignado: null,
  hecha: false,
  depende_de: null,
  ...extra,
});

const item = (id: string, modulos: string[], extra: Partial<Item> = {}): Item => ({
  id,
  tipo: "feature",
  titulo: `Ítem ${id}`,
  estado: "en_curso",
  owner: "ana",
  modulos,
  tareas: [],
  ramas_vinculadas: [],
  descripcion: "",
  ...extra,
});

const SIN_IGNORADOS = { archivos_ignorados: [] as string[] };

describe("módulos por carpeta completa", () => {
  it.each([
    ["src/payments/yape.ts", "src/payments", true],
    ["src/payments", "src/payments", true],
    ["src/payments/sub/a.ts", "src/payments", true],
    ["src/payments-legacy/a.ts", "src/payments", false],
    ["src/paymentsX.ts", "src/payments", false],
    ["lib/src/payments/a.ts", "src/payments", false],
    ["./src/payments/a.ts", "src/payments/", true],
  ])("%s ∈ %s → %s", (archivo, modulo, esperado) => {
    expect(perteneceAModulo(archivo, modulo)).toBe(esperado);
  });

  it("normaliza rutas", () => {
    expect(normalizarRuta("./src//x/")).toBe("src/x");
  });

  it("devuelve los módulos tocados en el orden declarado", () => {
    expect(
      modulosTocados(["src/checkout/a.ts", "src/payments/b.ts"], ["src/payments", "src/checkout", "src/sdk"]),
    ).toEqual(["src/payments", "src/checkout"]);
  });
});

describe("globs (picomatch)", () => {
  it("ramas_ignoradas y archivos_ignorados", () => {
    const rama = coincideGlob(["dependabot/**", "renovate/*"]);
    expect(rama("dependabot/npm/next-16")).toBe(true);
    expect(rama("renovate/zod")).toBe(true);
    expect(rama("feat/PAY-12-api")).toBe(false);
    const archivo = coincideGlob(["**/*.lock", "docs/**"]);
    expect(archivo("pnpm.lock")).toBe(true);
    expect(archivo("docs/hub/items/PAY-1.md")).toBe(true);
    expect(archivo("src/docs/a.ts")).toBe(false);
  });

  it("sin globs no ignora nada", () => {
    expect(coincideGlob([])("cualquier/cosa")).toBe(false);
  });
});

describe("vinculación por ID", () => {
  it.each([
    ["feat/PAY-12-api", ["PAY-12"]],
    ["feat/pay-12-api", ["PAY-12"]],
    ["Pay-12", ["PAY-12"]],
    ["feat/pay-120", ["PAY-120"]],
    ["feat/xpay-12", []],
    ["feat/PAY-12-y-PAY-13", ["PAY-12", "PAY-13"]],
    ["hotfix/checkout-fix", []],
    ["feat/PAY-012", []],
  ])("%s → %j", (rama, ids) => {
    expect(idsEnTexto(rama, "PAY")).toEqual(ids);
  });

  const items = [
    item("PAY-12", ["src/payments"]),
    item("PAY-13", ["src/checkout"], { ramas_vinculadas: ["arreglo-total"] }),
  ];

  it("feat/pay-120 no se vincula a PAY-12", () => {
    expect(itemDeRama({ nombre: "feat/pay-120" }, items, "PAY")).toBeNull();
  });

  it("detecta el ID sin distinguir mayúsculas", () => {
    expect(itemDeRama({ nombre: "feat/pay-12-api" }, items, "PAY")).toBe("PAY-12");
  });

  it("respeta la lista explícita ramas_vinculadas", () => {
    expect(itemDeRama({ nombre: "arreglo-total" }, items, "PAY")).toBe("PAY-13");
  });

  it("usa el título del PR si la rama no tiene ID", () => {
    expect(itemDeRama({ nombre: "mejoras", pr: { titulo: "PAY-13: total con descuentos" } }, items, "PAY")).toBe(
      "PAY-13",
    );
  });
});

describe("estados calculados de las tareas", () => {
  const tareas = [
    tarea("T1", { asignado: "ana" }),
    tarea("T2", { depende_de: "T1" }),
    tarea("T3", { asignado: "beto", hecha: true }),
    tarea("T4"),
    tarea("T5", { depende_de: "T3" }),
    tarea("T6", { asignado: "clara", depende_de: "T1" }),
  ];

  it.each([
    ["T1", "tomada"],
    ["T2", "bloqueada"],
    ["T3", "hecha"],
    ["T4", "libre"],
    ["T5", "libre"],
    ["T6", "bloqueada"],
  ])("%s está %s", (id, esperado) => {
    expect(
      estadoTarea(
        tareas.find((t) => t.id === id)!,
        tareas,
      ),
    ).toBe(esperado);
  });

  it("resume el ítem y lista a los participantes", () => {
    const i = item("PAY-1", [], { tareas });
    expect(resumenTareas(i)).toEqual({ total: 6, hechas: 1, libres: 2, tomadas: 1, bloqueadas: 2 });
    expect(participantes(i)).toEqual(["ana", "beto", "clara"]);
  });
});

describe("cruces", () => {
  const items = [
    item("PAY-12", ["src/payments", "src/checkout"]),
    item("PAY-13", ["src/checkout"], { estado: "propuesta" }),
    item("PAY-9", ["src/auth"], { estado: "en_review" }),
    item("PAY-8", ["src/ipn"], { estado: "hecha" }),
    item("PAY-10", ["src/paypal"], { estado: "cancelada" }),
  ];

  it("rama sin ítem que toca un módulo → alerta por cada ítem activo afectado", () => {
    const cruces = crucesDeRama(
      { nombre: "hotfix/checkout-fix", item: null, autor: "Clara", archivos: ["src/checkout/total.ts", "README.md"] },
      items,
      SIN_IGNORADOS,
    );
    expect(cruces).toEqual([
      {
        tipo: "sin_item",
        rama: "hotfix/checkout-fix",
        item_afectado: "PAY-12",
        modulos: ["src/checkout"],
        archivos: ["src/checkout/total.ts"],
        motivo: "hotfix/checkout-fix (sin ítem, de Clara) toca src/checkout, módulo de PAY-12",
      },
      expect.objectContaining({ tipo: "sin_item", item_afectado: "PAY-13" }),
    ]);
  });

  it("mismo ítem → nada", () => {
    expect(
      crucesDeRama(
        { nombre: "feat/PAY-12-api", item: "PAY-12", archivos: ["src/payments/a.ts"] },
        items,
        SIN_IGNORADOS,
      ),
    ).toEqual([]);
  });

  it("solapamiento aceptado (el propio ítem declara el módulo, aunque otro también) → nada", () => {
    expect(
      crucesDeRama(
        { nombre: "feat/PAY-12-ui", item: "PAY-12", archivos: ["src/checkout/pago.tsx"] },
        items,
        SIN_IGNORADOS,
      ),
    ).toEqual([]);
  });

  it("rama que sale de su plan → alerta fuera_del_plan", () => {
    const cruces = crucesDeRama(
      { nombre: "feat/PAY-13-fix", item: "PAY-13", archivos: ["src/checkout/total.ts", "src/payments/redondeo.ts"] },
      items,
      SIN_IGNORADOS,
    );
    expect(cruces).toEqual([
      {
        tipo: "fuera_del_plan",
        rama: "feat/PAY-13-fix",
        item_afectado: "PAY-12",
        modulos: ["src/payments"],
        archivos: ["src/payments/redondeo.ts"],
        motivo: "feat/PAY-13-fix (PAY-13) toca src/payments, que PAY-13 no declaró y es módulo de PAY-12",
      },
    ]);
  });

  it("ítems hechos o cancelados no generan cruces", () => {
    expect(
      crucesDeRama({ nombre: "x", item: null, archivos: ["src/ipn/a.ts", "src/paypal/b.ts"] }, items, SIN_IGNORADOS),
    ).toEqual([]);
  });

  it("archivos ignorados no generan cruces", () => {
    expect(
      crucesDeRama({ nombre: "x", item: null, archivos: ["src/checkout/snap.lock"] }, items, {
        archivos_ignorados: ["**/*.lock"],
      }),
    ).toEqual([]);
  });

  it("módulos parecidos no cruzan (src/payments vs src/payments-legacy)", () => {
    expect(
      crucesDeRama({ nombre: "x", item: null, archivos: ["src/payments-legacy/a.ts"] }, items, SIN_IGNORADOS),
    ).toEqual([]);
  });

  it("agrupa por rama para el aviso", () => {
    const cruces = calcularCruces(
      [{ nombre: "hotfix/checkout-fix", item: null, archivos: ["src/checkout/total.ts"] }],
      items,
      SIN_IGNORADOS,
    );
    expect(agruparPorRama(cruces)).toEqual([
      {
        rama: "hotfix/checkout-fix",
        tipo: "sin_item",
        modulos: ["src/checkout"],
        archivos: ["src/checkout/total.ts"],
        items: ["PAY-12", "PAY-13"],
        itemsTexto: "PAY-12 y PAY-13",
      },
    ]);
  });

  it("solapamiento_plan al crear: módulos compartidos con ítems activos, sin rama ni archivos", () => {
    expect(solapamientosPlan(["src/checkout/carrito", "src/sdk"], items)).toEqual([
      expect.objectContaining({
        tipo: "solapamiento_plan",
        item_afectado: "PAY-12",
        modulos: ["src/checkout"],
        archivos: [],
      }),
      expect.objectContaining({
        tipo: "solapamiento_plan",
        item_afectado: "PAY-13",
        modulos: ["src/checkout"],
        archivos: [],
      }),
    ]);
    expect(solapamientosPlan(["src/checkout"], items, "PAY-12").map((c) => c.item_afectado)).toEqual(["PAY-13"]);
    expect(solapamientosPlan(["src/ipn"], items)).toEqual([]);
  });
});
