/**
 * La demo de pagos-app produce exactamente lo que muestran las pantallas de Stitch,
 * calculado por el dominio (no escrito a mano).
 */
import { describe, expect, it } from "vitest";
import { proyectoDemo } from "@/demo/cargar";
import { RAMAS } from "@/demo/repo";
import { borradorDesdeRama, itemsQueComparten } from "@/domain/sin-vincular";
import {
  detalleItem,
  getItemSalida,
  haceCuanto,
  nombreAgente,
  siguienteIdDe,
  tablero,
  vistaEquipo,
} from "@/domain/vista";

const p = proyectoDemo();

describe("tablero de la demo", () => {
  const t = tablero(p);
  const col = (estado: string) => t.columnas.find((c) => c.estado === estado)!.items;

  it("columnas y orden", () => {
    expect(col("propuesta").map((i) => i.id)).toEqual(["PAY-13", "PAY-14"]);
    expect(col("en_curso").map((i) => i.id)).toEqual(["PAY-12", "PAY-11"]);
    expect(col("en_review").map((i) => i.id)).toEqual(["PAY-9"]);
    expect(col("hecha").map((i) => i.id)).toEqual(["PAY-8"]);
    expect(t.canceladas.map((i) => i.id)).toEqual(["PAY-10"]);
  });

  it.each([
    ["PAY-13", { hechas: 0, total: 2, libres: 2, bloqueadas: 0 }, [], false, 0, true],
    ["PAY-14", { hechas: 0, total: 3, libres: 3, bloqueadas: 0 }, [], false, 0, false],
    ["PAY-12", { hechas: 0, total: 3, libres: 0, bloqueadas: 1 }, ["ana", "beto"], true, 2, true],
    ["PAY-11", { hechas: 2, total: 3, libres: 1, bloqueadas: 0 }, ["clara"], true, 1, false],
    ["PAY-9", { hechas: 3, total: 3, libres: 0, bloqueadas: 0 }, ["beto"], true, 1, false],
    ["PAY-8", { hechas: 2, total: 2, libres: 0, bloqueadas: 0 }, ["ana", "beto"], false, 1, false],
  ])("tarjeta %s", (id, resumen, participantes, conAgente, ramas, conCruce) => {
    const r = t.columnas.flatMap((c) => c.items).find((i) => i.id === id)!;
    expect(r.resumen).toMatchObject(resumen);
    expect(r.participantes).toEqual(participantes);
    expect(r.conAgente).toBe(conAgente);
    expect(r.ramas).toBe(ramas);
    expect(r.conCruce).toBe(conCruce);
  });

  it("aviso de cruce: hotfix/checkout-fix (sin ítem, Clara) toca src/checkout de PAY-12 y PAY-13", () => {
    expect(p.avisos).toEqual([
      expect.objectContaining({
        rama: "hotfix/checkout-fix",
        tipo: "sin_item",
        autor: "clara",
        modulos: ["src/checkout"],
        itemsTexto: "PAY-12 y PAY-13",
      }),
    ]);
  });

  it("sin vincular: las 3 ramas de la demo (ni la vieja ni la ignorada)", () => {
    expect(p.sinVincular.map((r) => r.nombre)).toEqual(["hotfix/checkout-fix", "chore/logging", "experimento-graphql"]);
    expect(p.sinVincular.map((r) => haceCuanto(r.ultimoCommit, p.datos.ahora))).toEqual([
      "hace 3 h",
      "hace 1 día",
      "hace 12 días",
    ]);
  });
});

describe("los links de la demo llevan a algo que existe en pagos-app (HU-23)", () => {
  it("cada rama que se ve es una de las que crea scripts/sembrar-demo.mts", () => {
    const sembradas = RAMAS.filter((r) => r.mensaje).map((r) => r.nombre);
    expect(p.ramas.map((r) => r.nombre).sort()).toEqual([...sembradas].sort());
  });

  it("los PRs llevan el número que les da GitHub al sembrarlos en orden", () => {
    const numeros = RAMAS.filter((r) => r.mensaje).flatMap((r) => (r.pr ? [r.pr.numero] : []));
    expect(numeros).toEqual(numeros.map((_, i) => i + 1));
  });
});

describe("detalle de PAY-12", () => {
  const d = detalleItem(p, "PAY-12")!;

  it("tareas con estado calculado y vía", () => {
    expect(d.tareas.map((t) => [t.id, t.estado, t.asignado, t.via])).toEqual([
      ["T1", "tomada", "ana", "ui"],
      ["T2", "bloqueada", null, null],
      ["T3", "tomada", "beto", "mcp"],
    ]);
  });

  it("T1 tiene rama por el título de su PR, T3 por el nombre y T2 solo una sugerida (HU-23)", () => {
    expect(d.tareas.map((t) => [t.id, t.rama?.nombre ?? null, t.ramaSugerida])).toEqual([
      ["T1", "feat/PAY-12-api", "feat/PAY-12-T1-api-de-cobro"],
      ["T2", null, "feat/PAY-12-T2-pantalla-de-pago"],
      ["T3", "feat/PAY-12-T3-webhook", "feat/PAY-12-T3-webhook-de-confirmacion"],
    ]);
  });

  it("ramas, decisiones y actividad", () => {
    expect(d.ramas.map((r) => [r.nombre, r.autor, r.archivos.length, r.pr?.numero ?? null])).toEqual([
      ["feat/PAY-12-api", "ana", 4, 4],
      ["feat/PAY-12-T3-webhook", "beto", 2, null],
    ]);
    expect(d.decisiones.map((x) => [x.id, x.autor, x.via, x.fecha])).toEqual([["DEC-3", "beto", "mcp", "2026-12-05"]]);
    expect(d.actividad.map((e) => [e.descripcion, e.via, e.sha, haceCuanto(e.creada, p.datos.ahora)])).toEqual([
      ["tomó T1", "ui", "a4f9c12", "hace 1 h"],
      ["registró DEC-3", "mcp", "8e21b04", "hace 3 h"],
      ["tomó T3", "mcp", "b71e0a2", "hace 4 h"],
      ["Sincronización: 2 ramas vinculadas", "sistema", "3c7d901", "hace 5 h"],
    ]);
  });

  it("get_item devuelve ítem + ramas + decisiones + alertas", () => {
    const salida = getItemSalida(p, "PAY-12")!;
    expect(salida.id).toBe("PAY-12");
    expect(salida.ramas).toHaveLength(2);
    expect(salida.decisiones.map((x) => x.id)).toEqual(["DEC-3"]);
    expect(salida.alertas).toEqual([
      expect.objectContaining({ tipo: "sin_item", rama: "hotfix/checkout-fix", item_afectado: "PAY-12" }),
    ]);
    expect(getItemSalida(p, "PAY-99")).toBeNull();
  });

  it("get_item da las mismas URLs que las pantallas y la rama sugerida de cada tarea (HU-23)", () => {
    const R = "https://github.com/glender222/pagos-app";
    const salida = getItemSalida(p, "PAY-12")!;
    expect(salida.url).toBe(`${R}/blob/hub/docs/hub/items/PAY-12.md?plain=1`);
    expect(salida.tareas[2]).toEqual({
      id: "T3",
      titulo: "Webhook de confirmación",
      asignado: "beto",
      hecha: false,
      depende_de: null,
      estado: "tomada",
      url: `${R}/blob/hub/docs/hub/items/PAY-12.md?plain=1#L21-L25`,
      rama: "feat/PAY-12-T3-webhook",
      rama_sugerida: "feat/PAY-12-T3-webhook-de-confirmacion",
    });
    expect(salida.ramas.map((r) => [r.url, r.pr?.url ?? null])).toEqual([
      [`${R}/tree/feat/PAY-12-api`, `${R}/pull/4`],
      [`${R}/tree/feat/PAY-12-T3-webhook`, null],
    ]);
    expect(salida.decisiones[0]!.url).toBe(`${R}/blob/hub/docs/hub/decisions/DEC-3.md?plain=1`);
  });
});

describe("equipo de la demo (HU-12)", () => {
  const v = vistaEquipo(p);
  const de = (h: string) => v.miembros.find((m) => m.miembro.handle === h)!;

  it("cada miembro con sus tareas tomadas, ramas activas y trabajo sin ítem", () => {
    expect(de("clara").tareas).toEqual([]);
    expect(de("clara").ramas.map((r) => [r.nombre, r.pr?.numero])).toEqual([["feat/PAY-11-retries", 3]]);
    expect(de("clara").sinItem.map((x) => [x.rama.nombre, x.aviso?.items])).toEqual([
      ["hotfix/checkout-fix", ["PAY-12", "PAY-13"]],
    ]);
    expect(de("ana").tareas).toEqual([
      expect.objectContaining({ itemId: "PAY-12", id: "T1", titulo: "API de cobro", via: "ui" }),
    ]);
    expect(de("ana").sinItem.map((x) => x.rama.pr?.numero)).toEqual([5]);
    expect(de("beto").tareas).toEqual([
      expect.objectContaining({ itemId: "PAY-12", id: "T3", titulo: "Webhook de confirmación", via: "mcp" }),
    ]);
    expect(
      de("beto")
        .ramas.map((r) => r.nombre)
        .sort(),
    ).toEqual(["feat/PAY-12-T3-webhook", "feat/PAY-9-auth"]);
  });

  it("tareas libres por ítem (6) y las bloqueadas aparte, con a quién esperan", () => {
    expect(v.totalLibres).toBe(6);
    expect(v.libres.map((g) => [g.item.id, g.libres.length, g.conCruce])).toEqual([
      ["PAY-11", 1, false],
      ["PAY-13", 2, true],
      ["PAY-14", 3, false],
    ]);
    expect(v.bloqueadas).toEqual([
      expect.objectContaining({
        itemId: "PAY-12",
        id: "T2",
        titulo: "Pantalla de pago",
        espera: { id: "T1", asignado: "ana" },
      }),
    ]);
  });

  it("nombre del agente: producto + handle", () => {
    expect(nombreAgente("Claude Code", "beto")).toBe("claude-code-beto");
    expect(nombreAgente("Cursor", "clara")).toBe("cursor-clara");
  });
});

describe("sin vincular de la demo (HU-11)", () => {
  it("las 3 ramas sin ítem; el hotfix sugiere PAY-12 y PAY-13 y se prellena como bug", () => {
    expect(p.sinVincular.map((r) => r.nombre).sort()).toEqual([
      "chore/logging",
      "experimento-graphql",
      "hotfix/checkout-fix",
    ]);
    const hotfix = p.sinVincular.find((r) => r.nombre === "hotfix/checkout-fix")!;
    expect(itemsQueComparten(hotfix.archivos, p.datos.items).map((x) => x.item.id)).toEqual(["PAY-12", "PAY-13"]);
    expect(borradorDesdeRama(hotfix, ["clara", "ana", "beto"], "ana")).toMatchObject({
      titulo: "Checkout fix",
      tipo: "bug",
      owner: "clara",
    });
    expect(siguienteIdDe(p.datos.items, "PAY")).toBe("PAY-15");
  });
});
