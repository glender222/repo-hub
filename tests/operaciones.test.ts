/** HU-04 y HU-05: operaciones puras sobre ítems y tareas, con los códigos del contrato. */
import { describe, expect, it } from "vitest";
import { HubError } from "@/domain/errores";
import {
  actualizarTarea,
  agregarTarea,
  aplicarCambios,
  liberarTarea,
  nuevoItem,
  tomarTarea,
} from "@/domain/operaciones";
import { solapamientosPlan } from "@/domain/solapamiento";
import type { Item } from "@/domain/schemas";

const PAY12: Item = {
  id: "PAY-12",
  tipo: "feature",
  titulo: "Pagos con Yape",
  estado: "en_curso",
  owner: "ana",
  modulos: ["src/payments", "src/checkout"],
  tareas: [
    { id: "T1", titulo: "API de cobro", asignado: "ana", hecha: false, depende_de: null },
    { id: "T2", titulo: "Pantalla de pago", asignado: null, hecha: false, depende_de: "T1" },
    { id: "T3", titulo: "Webhook de confirmación", asignado: "beto", hecha: false, depende_de: null },
    { id: "T4", titulo: "Docs", asignado: null, hecha: false, depende_de: null },
  ],
  ramas_vinculadas: [],
  descripcion: "Cobrar con Yape.",
};

function codigo(f: () => unknown): string | null {
  try {
    f();
    return null;
  } catch (e) {
    return e instanceof HubError ? e.code : `no-HubError: ${(e as Error).message}`;
  }
}

describe("nuevoItem (create_item)", () => {
  it("arma el ítem en propuesta, con tareas T1..Tn y módulos normalizados", () => {
    const i = nuevoItem(
      "PAY-15",
      {
        titulo: " Cupones ",
        tipo: "feature",
        modulos: ["./src/checkout/", "src/promotions", "src/checkout"],
        tareas: [{ titulo: "Modelo" }, { titulo: "Aplicar", depende_de: "T1" }],
      },
      "clara",
    );
    expect(i).toMatchObject({
      id: "PAY-15",
      titulo: "Cupones",
      estado: "propuesta",
      owner: "clara",
      modulos: ["src/checkout", "src/promotions"],
    });
    expect(i.tareas.map((t) => [t.id, t.depende_de])).toEqual([
      ["T1", null],
      ["T2", "T1"],
    ]);
  });

  it.each([
    ["sin módulos", { titulo: "X", tipo: "feature", modulos: [] }],
    ["tipo inventado", { titulo: "X", tipo: "epic", modulos: ["src/a"] }],
    [
      "dependencia inexistente",
      { titulo: "X", tipo: "bug", modulos: ["src/a"], tareas: [{ titulo: "a", depende_de: "T9" }] },
    ],
    ["campo extra", { titulo: "X", tipo: "bug", modulos: ["src/a"], estado: "hecha" }],
  ])("VALIDATION: %s", (_, input) => {
    expect(codigo(() => nuevoItem("PAY-1", input as never, "ana"))).toBe("VALIDATION");
  });
});

describe("aplicarCambios (update_item)", () => {
  it("cambia solo los campos permitidos", () => {
    const i = aplicarCambios(PAY12, { estado: "en_review", modulos: ["src/payments/"] });
    expect(i.estado).toBe("en_review");
    expect(i.modulos).toEqual(["src/payments"]);
    expect(i.tareas).toEqual(PAY12.tareas);
  });

  it.each([
    ["id", { id: "PAY-99" }],
    ["tareas", { tareas: [] }],
    ["ramas_vinculadas", { ramas_vinculadas: ["x"] }],
    ["vacío", {}],
    ["estado inválido", { estado: "bloqueado" }],
  ])("VALIDATION: %s", (_, cambios) => {
    expect(codigo(() => aplicarCambios(PAY12, cambios))).toBe("VALIDATION");
  });
});

describe("tareas", () => {
  it.each<[string, () => unknown, string | null]>([
    ["tomar una libre", () => tomarTarea(PAY12, "T4", "clara"), null],
    ["tomar la propia otra vez (idempotente)", () => tomarTarea(PAY12, "T1", "ana"), null],
    ["tomar una tomada", () => tomarTarea(PAY12, "T3", "clara"), "TASK_TAKEN"],
    ["tomar una bloqueada", () => tomarTarea(PAY12, "T2", "clara"), "TASK_BLOCKED"],
    ["tomar una que no existe", () => tomarTarea(PAY12, "T9", "clara"), "NOT_FOUND"],
    ["liberar la propia", () => liberarTarea(PAY12, "T3", "beto", false), null],
    ["liberar la de otro siendo owner del proyecto", () => liberarTarea(PAY12, "T3", "clara", true), null],
    ["liberar la de otro sin ser owner", () => liberarTarea(PAY12, "T3", "ana", false), "NOT_ALLOWED"],
    ["liberar una que no existe", () => liberarTarea(PAY12, "T9", "ana", true), "NOT_FOUND"],
    ["marcar hecha", () => actualizarTarea(PAY12, { item_id: "PAY-12", task_id: "T1", hecha: true }), null],
    [
      "dependencia a sí misma",
      () => actualizarTarea(PAY12, { item_id: "PAY-12", task_id: "T4", depende_de: "T4" }),
      "VALIDATION",
    ],
    ["ciclo", () => actualizarTarea(PAY12, { item_id: "PAY-12", task_id: "T1", depende_de: "T2" }), "VALIDATION"],
    ["agregar con dependencia inexistente", () => agregarTarea(PAY12, { titulo: "x", depende_de: "T7" }), "VALIDATION"],
  ])("%s", (_, f, esperado) => {
    expect(codigo(f)).toBe(esperado);
  });

  it("tomar asigna, liberar desasigna", () => {
    expect(tomarTarea(PAY12, "T4", "clara").tareas[3]!.asignado).toBe("clara");
    expect(liberarTarea(PAY12, "T1", "ana", false).tareas[0]!.asignado).toBeNull();
  });

  it("al marcar T1 hecha, T2 se puede tomar", () => {
    const hecha = actualizarTarea(PAY12, { item_id: "PAY-12", task_id: "T1", hecha: true });
    expect(tomarTarea(hecha, "T2", "clara").tareas[1]!.asignado).toBe("clara");
  });

  it("agregar usa el siguiente número", () => {
    const r = agregarTarea(PAY12, { titulo: "Tests", depende_de: "T1" });
    expect(r.taskId).toBe("T5");
    expect(r.item.tareas.at(-1)).toMatchObject({ id: "T5", depende_de: "T1", asignado: null, hecha: false });
  });
});

describe("solapamiento de plan (aviso del modal)", () => {
  const PAY13: Item = {
    ...PAY12,
    id: "PAY-13",
    titulo: "Error en total",
    estado: "propuesta",
    modulos: ["src/checkout"],
  };
  const viejo: Item = { ...PAY12, id: "PAY-8", estado: "hecha", modulos: ["src/checkout"] };

  it("avisa de los ítems activos que comparten módulos (carpeta completa)", () => {
    const c = solapamientosPlan(["src/checkout/cupones", "src/promotions"], [PAY12, PAY13, viejo]);
    expect(c.map((x) => [x.item_afectado, x.modulos])).toEqual([
      ["PAY-12", ["src/checkout"]],
      ["PAY-13", ["src/checkout"]],
    ]);
    expect(solapamientosPlan(["src/checkout-v2"], [PAY12])).toEqual([]);
  });

  it("al editar, no se avisa contra sí mismo", () => {
    expect(solapamientosPlan(["src/payments"], [PAY12], "PAY-12")).toEqual([]);
  });
});
