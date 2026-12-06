import { describe, expect, it } from "vitest";
import { agruparPorRama, calcularCruces, crucesDeRama, solapamientosPlan } from "@/domain/cruces";
import { estadoTarea, participantes, resumenTareas } from "@/domain/estados";
import { coincideGlob, modulosTocados, normalizarRuta, perteneceAModulo } from "@/domain/modulos";
import { TIPOS_ITEM, type Item, type Tarea } from "@/domain/schemas";
import { borradorDesdeRama } from "@/domain/sin-vincular";
import { idsEnTexto, itemDeRama, ramaDeTarea, ramaSugerida } from "@/domain/vinculos";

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

describe("la rama de una tarea se reconoce solo por su ID (HU-23)", () => {
  const rama = (nombre: string, extra: { item?: string | null; titulo?: string; ultimoCommit?: string } = {}) => ({
    nombre,
    item: extra.item === undefined ? "PAY-12" : extra.item,
    ultimoCommit: extra.ultimoCommit ?? "2026-12-06T10:00:00Z",
    pr: extra.titulo ? { titulo: extra.titulo } : null,
  });

  it.each([
    ["en el nombre", rama("feat/PAY-12-T1-api"), true],
    ["en minúsculas", rama("feat/pay-12-t1-api"), true],
    ["al final del nombre", rama("PAY-12/T1"), true],
    ["en el título del PR", rama("feat/PAY-12-api", { titulo: "PAY-12/T1: API de cobro" }), true],
    ["entre paréntesis en el título", rama("mejoras", { titulo: "PAY-12 (T1) API" }), true],
    ["T1 no es T12", rama("feat/PAY-12-T12-api"), false],
    ["T1 no es T1a", rama("feat/PAY-12-T1a"), false],
    ["la tarea tiene que ir justo después del ítem", rama("feat/PAY-12-api-T1"), false],
    ["sin ID de tarea", rama("feat/PAY-12-api"), false],
    ["la tarea de otro ítem", rama("feat/PAY-13-T1-api", { item: "PAY-13" }), false],
    ["vinculada a mano a otro ítem", rama("feat/PAY-12-T1-api", { item: "PAY-13" }), false],
  ])("%s", (_, r, esperado) => {
    expect(ramaDeTarea("PAY-12", "T1", [r])).toBe(esperado ? r : null);
  });

  it("si hay varias, la del commit más reciente", () => {
    const vieja = rama("feat/PAY-12-T1-intento", { ultimoCommit: "2026-12-01T10:00:00Z" });
    const nueva = rama("feat/PAY-12-T1-api", { ultimoCommit: "2026-12-06T10:00:00Z" });
    expect(ramaDeTarea("PAY-12", "T1", [vieja, nueva])).toBe(nueva);
  });
});

describe("nombre de rama sugerido (HU-23)", () => {
  it.each([
    ["feature", "Alertar tras 5 fallos seguidos", "feat/PAY-11-T3-alertar-tras-5-fallos-seguidos"],
    ["bug", "Corregir el redondeo (ñandú)", "fix/PAY-11-T3-corregir-el-redondeo-nandu"],
    ["refactor", "  ¿Separar módulos?  ", "refactor/PAY-11-T3-separar-modulos"],
    ["chore", "🚀", "chore/PAY-11-T3"],
    [
      "feature",
      "Pantalla de confirmación de pago con comprobante descargable en PDF",
      "feat/PAY-11-T3-pantalla-de-confirmacion-de-pago-con",
    ],
    ["feature", "x".repeat(60), `feat/PAY-11-T3-${"x".repeat(40)}`],
  ] as const)("%s: %s → %s", (tipo, titulo, esperado) => {
    expect(ramaSugerida({ id: "PAY-11", tipo }, { id: "T3", titulo })).toBe(esperado);
  });

  it("Repo Hub la reconoce como de esa tarea y de ninguna otra, y le da el mismo tipo", () => {
    for (const tipo of TIPOS_ITEM) {
      const tareas = [tarea("T1"), tarea("T3", { titulo: "T1 y PAY-13 juntas" }), tarea("T30")];
      const items = [item("PAY-11", ["src/webhooks"], { tipo, tareas }), item("PAY-13", ["src/checkout"])];
      const nombre = ramaSugerida(items[0]!, tareas[1]!);
      const rama = {
        nombre,
        pr: null,
        ultimoCommit: "2026-12-06T10:00:00Z",
        item: itemDeRama({ nombre }, items, "PAY"),
      };
      expect(rama.item).toBe("PAY-11");
      expect(tareas.filter((t) => ramaDeTarea("PAY-11", t.id, [rama])).map((t) => t.id)).toEqual(["T3"]);
      expect(borradorDesdeRama({ nombre, autor: "ana", archivos: [], pr: null }, [], "ana").tipo).toBe(tipo);
    }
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
