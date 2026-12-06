/** HU-16 · Reglas del onboarding: fuentes, validación contra el índice y demo. */
import { describe, expect, it } from "vitest";
import { proyectoDemo } from "@/demo/cargar";
import { ONBOARDING_DEMO } from "@/demo/onboarding";
import { ESQUEMA_SALIDA, fuentesOnboarding, validarOnboarding } from "@/domain/onboarding";

const f = fuentesOnboarding(proyectoDemo());

describe("onboarding", () => {
  it("las fuentes son el índice, sin ítems cancelados", () => {
    expect(f.items.map((i) => i.id)).toEqual(["PAY-8", "PAY-9", "PAY-11", "PAY-12", "PAY-13", "PAY-14"]);
    expect(f.decisiones.map((d) => d.id).sort()).toEqual(["DEC-2", "DEC-3"]);
  });

  it("el onboarding de la demo cumple la regla", () => {
    expect(validarOnboarding(ONBOARDING_DEMO, f)).toEqual({ ok: true, datos: ONBOARDING_DEMO });
  });

  it("item_id null (salida estricta) equivale a no tenerlo", () => {
    const r = validarOnboarding(
      { ...ONBOARDING_DEMO, por_donde_empezar: [{ texto: "Lee el README", item_id: null }] },
      f,
    );
    expect(r).toMatchObject({ ok: true, datos: { por_donde_empezar: [{ texto: "Lee el README" }] } });
  });

  it.each([
    ["un ítem que no existe", { que_se_construye: [{ item_id: "PAY-99", resumen: "x" }] }, "PAY-99"],
    ["un ítem cancelado", { que_se_construye: [{ item_id: "PAY-10", resumen: "x" }] }, "PAY-10"],
    [
      "un ID inventado dentro del texto",
      { por_donde_empezar: [{ texto: "Sigue con PAY-77", item_id: null }] },
      "PAY-77",
    ],
    ["una decisión que no existe", { decisiones: [{ decision_id: "DEC-9", por_que_importa: "x" }] }, "DEC-9"],
    ["una persona que no existe", { a_quien_preguntar: [{ modulo: "src/auth", miembro: "zoe" }] }, "@zoe"],
    ["un módulo que no existe", { a_quien_preguntar: [{ modulo: "src/nada", miembro: "ana" }] }, "src/nada"],
  ])("descarta la respuesta completa si menciona %s", (_n, cambio, que) => {
    expect(validarOnboarding({ ...ONBOARDING_DEMO, ...cambio }, f)).toEqual({
      ok: false,
      problemas: [`${que} no existe`],
    });
  });

  it.each([[null], ["texto"], [{}]])("descarta una salida con otra forma: %j", (salida) => {
    expect(validarOnboarding(salida, f).ok).toBe(false);
  });

  it("el esquema estricto pide todas las propiedades", () => {
    for (const p of Object.values(ESQUEMA_SALIDA.properties)) {
      expect(p.items.required).toEqual(Object.keys(p.items.properties));
      expect(p.items.additionalProperties).toBe(false);
    }
  });
});
