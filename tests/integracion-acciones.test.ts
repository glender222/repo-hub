/**
 * Cierre del Sprint 1 (HU-04, HU-05, HU-06): crear un ítem y tomar una tarea
 * quedan escritos en la rama hub, un commit por acción, con autor hub-bot y el
 * actor real en el trailer; la actividad queda en la base.
 */
import { sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { cifrar } from "@/adapters/crypto";
import { cerrarDb, getDb } from "@/adapters/db/client";
import { leerDecision, leerItem } from "@/domain/markdown";
import { getEnv } from "@/env";
import { contextoDe } from "@/services/contexto";
import { recordDecision } from "@/services/decisiones";
import { createItem, updateItem } from "@/services/items";
import { cargarProyecto } from "@/services/lectura";
import { registrarIngreso } from "@/services/miembros";
import { crearProyecto } from "@/services/proyectos";
import { claimTask, createTask, releaseTask, updateTask } from "@/services/tareas";
import { githubFalso } from "./github-falso";
import { server } from "./setup";

describe.runIf(process.env.TEST_DATABASE)("acciones sobre la rama hub (integración)", () => {
  let gh: ReturnType<typeof githubFalso>;
  let owner: { id: number; handle: string };
  let ana: { id: number; handle: string };

  beforeEach(async () => {
    await getDb().execute(
      sql`truncate actividad, items_indice, decisiones_indice, membresias, proyectos, miembros cascade`,
    );
    gh = githubFalso();
    server.use(...gh.handlers);
    owner = await registrarIngreso({ githubId: 1, handle: "glender222", nombre: "Glender", avatarUrl: null });
    ana = await registrarIngreso({ githubId: 2, handle: "ana", nombre: "Ana", avatarUrl: null });
    await crearProyecto({
      miembro: owner,
      repo: "glender222/pagos-app",
      clave: "PAY",
      plan: "gratis",
      tokenCifrado: cifrar("gho_prueba", getEnv().ENCRYPTION_KEY),
    });
    // Ana entra al proyecto como miembro (las invitaciones llegan en S3).
    await getDb().execute(
      sql`insert into membresias (proyecto_id, miembro_id, rol) select id, ${ana.id}, 'miembro' from proyectos`,
    );
    gh.commits.length = 0;
  });

  afterAll(cerrarDb);

  const ctx = (m: { id: number; handle: string }, via: "ui" | "mcp" = "ui") =>
    contextoDe("glender222", "pagos-app", m, via);

  it("crear PAY-1 con dos tareas y tomar T1: dos commits de hub-bot con el actor", async () => {
    const c = await ctx(owner);
    const { id, avisos } = await createItem(c, {
      titulo: "Cupones de descuento",
      tipo: "feature",
      modulos: ["src/checkout"],
      tareas: [{ titulo: "Modelo de cupones" }, { titulo: "Aplicar en el checkout", depende_de: "T1" }],
    });
    expect(id).toBe("PAY-1");
    expect(avisos).toEqual([]);
    await claimTask(c, { item_id: "PAY-1", task_id: "T1" });

    expect(gh.commits.map((x) => [x.rama, x.ruta, x.mensaje])).toEqual([
      ["hub", "docs/hub/items/PAY-1.md", "create_item PAY-1\n\nActor: glender222 via ui"],
      ["hub", "docs/hub/items/PAY-1.md", "claim_task PAY-1/T1\n\nActor: glender222 via ui"],
    ]);
    expect(new Set(gh.commits.map((x) => x.autor.email))).toEqual(new Set(["hub-bot@glendervargas.me"]));
    const item = leerItem(gh.contenido("docs/hub/items/PAY-1.md")!);
    expect(item.tareas.map((t) => t.asignado)).toEqual(["glender222", null]);

    const vista = await cargarProyecto("glender222", "pagos-app", owner);
    expect(vista!.proyecto.datos.actividad.map((e) => `${e.actor} ${e.descripcion} · ${e.via}`)).toEqual([
      "glender222 tomó T1 · ui",
      "glender222 creó PAY-1 · ui",
      "glender222 Sincronización: 0 ramas vinculadas · sistema",
    ]);
  });

  it("IDs: máximo + 1 contando cancelados; avisos de solapamiento", async () => {
    const c = await ctx(owner);
    gh.poner(
      "docs/hub/items/PAY-7.md",
      "---\nid: PAY-7\ntipo: chore\ntitulo: Viejo\nestado: cancelada\nowner: ana\nmodulos: [src/old]\ntareas: []\nramas_vinculadas: []\n---\n",
    );
    gh.poner(
      "docs/hub/items/PAY-3.md",
      "---\nid: PAY-3\ntipo: feature\ntitulo: Yape\nestado: en_curso\nowner: ana\nmodulos: [src/checkout]\ntareas: []\nramas_vinculadas: []\n---\n",
    );
    const r = await createItem(c, { titulo: "Cupones", tipo: "feature", modulos: ["src/checkout/cupones"] });
    expect(r.id).toBe("PAY-8");
    expect(r.avisos.map((a) => a.item_afectado)).toEqual(["PAY-3"]);
  });

  it("HU-05: TASK_TAKEN, TASK_BLOCKED, liberar y completar desbloquea", async () => {
    const yo = await ctx(owner);
    const ella = await ctx(ana, "mcp");
    await createItem(yo, {
      titulo: "Cupones",
      tipo: "feature",
      modulos: ["src/checkout"],
      tareas: [{ titulo: "Modelo" }, { titulo: "Aplicar", depende_de: "T1" }],
    });
    await claimTask(ella, { item_id: "PAY-1", task_id: "T1" });
    await expect(claimTask(yo, { item_id: "PAY-1", task_id: "T1" })).rejects.toMatchObject({ code: "TASK_TAKEN" });
    await expect(claimTask(yo, { item_id: "PAY-1", task_id: "T2" })).rejects.toMatchObject({
      code: "TASK_BLOCKED",
    });
    await expect(claimTask(yo, { item_id: "PAY-9", task_id: "T1" })).rejects.toMatchObject({ code: "NOT_FOUND" });

    await updateTask(ella, { item_id: "PAY-1", task_id: "T1", hecha: true });
    await claimTask(yo, { item_id: "PAY-1", task_id: "T2" });
    // Ana no puede liberar la de Glender; Glender (owner) sí puede liberar la de Ana.
    await expect(releaseTask(ella, { item_id: "PAY-1", task_id: "T2" })).rejects.toMatchObject({
      code: "NOT_ALLOWED",
    });
    await releaseTask(yo, { item_id: "PAY-1", task_id: "T1" });

    const t = await createTask(ella, { item_id: "PAY-1", titulo: "Tests", depende_de: "T2" });
    expect(t.task_id).toBe("T3");
    expect(gh.commits.at(-1)!.mensaje).toBe("create_task PAY-1\n\nActor: ana via mcp");
  });

  it("update_item: lista blanca y dueño del equipo", async () => {
    const c = await ctx(owner);
    await createItem(c, { titulo: "Cupones", tipo: "feature", modulos: ["src/checkout"] });
    await updateItem(c, { id: "PAY-1", cambios: { estado: "en_curso", owner: "ana" } });
    expect(leerItem(gh.contenido("docs/hub/items/PAY-1.md")!)).toMatchObject({ estado: "en_curso", owner: "ana" });
    await expect(updateItem(c, { id: "PAY-1", cambios: { tareas: [] } })).rejects.toMatchObject({
      code: "VALIDATION",
    });
    await expect(updateItem(c, { id: "PAY-1", cambios: { owner: "desconocido" } })).rejects.toMatchObject({
      code: "VALIDATION",
    });
    await expect(updateItem(c, { id: "PAY-2", cambios: { titulo: "x" } })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("HU-06: record_decision crea DEC-N con item y aparece en el detalle", async () => {
    const c = await ctx(ana, "mcp");
    await createItem(c, { titulo: "Yape", tipo: "feature", modulos: ["src/payments"] });
    gh.poner("docs/hub/decisions/DEC-2.md", "x");
    const r = await recordDecision(c, {
      item_id: "PAY-1",
      titulo: "Webhooks en vez de polling",
      contexto: "El polling gasta cuota.",
      decision: "Confirmar por webhook.",
    });
    expect(r.id).toBe("DEC-3");
    const d = leerDecision(gh.contenido("docs/hub/decisions/DEC-3.md")!);
    expect(d).toMatchObject({ id: "DEC-3", item: "PAY-1", autor: "ana" });
    expect(gh.commits.at(-1)!.mensaje).toBe("record_decision DEC-3\n\nActor: ana via mcp");
    await expect(
      recordDecision(c, { item_id: "PAY-9", titulo: "x", contexto: "x", decision: "x" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
