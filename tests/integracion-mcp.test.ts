/**
 * HU-13 (token del agente) y HU-14 (tools del MCP) contra la base real y el
 * GitHub falso, llamando al route handler de /api/mcp como lo haría Claude Code.
 */
import { sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { POST, GET } from "@/app/api/mcp/route";
import { cifrar } from "@/adapters/crypto";
import { cerrarDb, getDb } from "@/adapters/db/client";
import { leerItem } from "@/domain/markdown";
import { toolInputs } from "@/domain/schemas";
import { getEnv } from "@/env";
import { contextoDe } from "@/services/contexto";
import { cargarProyecto } from "@/services/lectura";
import { registrarIngreso } from "@/services/miembros";
import { crearProyecto } from "@/services/proyectos";
import { sincronizar } from "@/services/sincronizacion";
import { crearTokenAgente, misTokens, revocarToken } from "@/services/tokens";
import { githubFalso } from "./github-falso";
import { server } from "./setup";

describe.runIf(process.env.TEST_DATABASE)("MCP (integración)", () => {
  let gh: ReturnType<typeof githubFalso>;
  let owner: { id: number; handle: string };
  let ana: { id: number; handle: string };
  let token: string;
  let n = 0;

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
    await getDb().execute(
      sql`insert into membresias (proyecto_id, miembro_id, rol) select id, ${ana.id}, 'miembro' from proyectos`,
    );
    token = (
      await crearTokenAgente(await contextoDe("glender222", "pagos-app", ana, "ui"), { producto: "Claude Code" })
    ).token;
    gh.commits.length = 0;
  });

  afterAll(cerrarDb);

  async function rpc(method: string, params?: unknown, t: string | null = token) {
    const res = await POST(
      new Request("http://localhost/api/mcp", {
        method: "POST",
        headers: { "content-type": "application/json", ...(t ? { authorization: `Bearer ${t}` } : {}) },
        body: JSON.stringify({ jsonrpc: "2.0", id: ++n, method, params }),
      }),
    );
    return { status: res.status, cuerpo: res.status === 202 ? null : await res.json() };
  }
  const call = async (name: string, args: unknown) =>
    (await rpc("tools/call", { name, arguments: args })).cuerpo.result;

  it("HU-13: el token se guarda como hash y se puede revocar", async () => {
    expect(token).toMatch(/^rh_[\w-]{43}$/);
    const filas = await getDb().execute(sql`select hash, prefijo from tokens_agente`);
    expect(filas.rows).toHaveLength(1);
    expect(JSON.stringify(filas.rows)).not.toContain(token);
    expect(filas.rows[0]!.prefijo).toBe(token.slice(0, 9));

    const ctxAna = await contextoDe("glender222", "pagos-app", ana, "ui");
    const [t] = await misTokens(ctxAna);
    expect((await rpc("ping")).status).toBe(200);
    await revocarToken(ctxAna, t!.id);
    expect(await rpc("ping")).toMatchObject({ status: 401, cuerpo: { error: { data: { code: "UNAUTHORIZED" } } } });
    // El dueño no puede revocar tokens ajenos.
    const otro = await crearTokenAgente(ctxAna, { producto: "Cursor" });
    await expect(revocarToken(await contextoDe("glender222", "pagos-app", owner, "ui"), otro.id)).rejects.toMatchObject(
      {
        code: "NOT_FOUND",
      },
    );
  });

  it("sin token o con uno inventado: 401", async () => {
    expect((await rpc("initialize", {}, null)).status).toBe(401);
    expect((await rpc("initialize", {}, "rh_inventado")).status).toBe(401);
    expect(GET().status).toBe(405);
  });

  it("initialize y tools/list: las 11 tools con el esquema del contrato", async () => {
    const init = await rpc("initialize", {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "t", version: "1" },
    });
    expect(init.cuerpo.result).toMatchObject({ protocolVersion: "2025-06-18", serverInfo: { name: "repo-hub" } });
    const instrucciones: string = init.cuerpo.result.instructions;
    const nombrados = instrucciones.match(/[a-z]+(?:_[a-z]+)+/g)!;
    expect(nombrados.filter((x) => !(x in toolInputs) && x !== "rama_sugerida")).toEqual([]);
    expect(nombrados).toEqual(expect.arrayContaining(["check_overlap", "rama_sugerida"]));

    const notif = await POST(
      new Request("http://localhost/api/mcp", {
        method: "POST",
        headers: { authorization: `Bearer ${token}` },
        body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }),
      }),
    );
    expect(notif.status).toBe(202);

    const { tools } = (await rpc("tools/list")).cuerpo.result;
    expect(tools.map((t: { name: string }) => t.name).sort()).toEqual(Object.keys(toolInputs).sort());
    const claim = tools.find((t: { name: string }) => t.name === "claim_task");
    expect(claim.inputSchema).toMatchObject({ type: "object", required: ["item_id", "task_id"] });
    expect((await rpc("metodo/inventado")).cuerpo.error.code).toBe(-32601);
  });

  it("escribir por MCP usa los mismos servicios y queda como 'via mcp'", async () => {
    const r = await call("create_item", {
      titulo: "Pagos con Yape",
      tipo: "feature",
      modulos: ["src/payments"],
      tareas: [{ titulo: "API" }, { titulo: "Pantalla", depende_de: "T1" }],
    });
    expect(r.isError).toBe(false);
    expect(r.structuredContent).toEqual({ id: "PAY-1", avisos: [] });

    expect((await call("claim_task", { item_id: "PAY-1", task_id: "T1" })).structuredContent).toEqual({
      asignado: "ana",
    });
    expect(gh.commits.map((c) => c.mensaje)).toEqual([
      "create_item PAY-1\n\nActor: ana via mcp",
      "claim_task PAY-1/T1\n\nActor: ana via mcp",
    ]);
    expect(leerItem(gh.contenido("docs/hub/items/PAY-1.md")!).owner).toBe("ana");

    const bloqueada = await call("claim_task", { item_id: "PAY-1", task_id: "T2" });
    expect(bloqueada.isError).toBe(true);
    expect(bloqueada.structuredContent.code).toBe("TASK_BLOCKED");

    const invalida = await call("create_task", { item_id: "PAY-1" });
    expect(invalida).toMatchObject({ isError: true, structuredContent: { code: "VALIDATION" } });

    const vista = await cargarProyecto("glender222", "pagos-app", owner);
    expect(vista!.proyecto.datos.actividad.filter((e) => e.via === "mcp").map((e) => e.descripcion)).toEqual([
      "tomó T1",
      "creó PAY-1",
    ]);
    // El agente aparece en el equipo.
    expect(vista!.proyecto.miembro("ana").agente).toEqual({ id: "claude-code-ana", producto: "Claude Code" });
  });

  it("lectura: list_items, get_item y check_overlap avisa un cruce antes de codificar", async () => {
    await call("create_item", {
      titulo: "Yape",
      tipo: "feature",
      modulos: ["src/payments", "src/checkout"],
      tareas: [{ titulo: "API" }],
    });
    await call("create_item", { titulo: "Carrito", tipo: "bug", modulos: ["src/cart"] });

    const lista = (await call("list_items", {})).structuredContent;
    expect(lista.items.map((i: { id: string; tareas_libres: unknown[] }) => [i.id, i.tareas_libres.length])).toEqual([
      ["PAY-1", 1],
      ["PAY-2", 0],
    ]);
    expect((await call("get_item", { id: "PAY-1" })).structuredContent.tareas[0]).toMatchObject({
      id: "T1",
      estado: "libre",
    });
    expect((await call("get_item", { id: "PAY-9" })).structuredContent.code).toBe("NOT_FOUND");

    const cruce = (
      await call("check_overlap", { paths: ["./src/checkout/total.ts", "src/cart/a.ts"], item_id: "PAY-2" })
    ).structuredContent;
    expect(cruce.cruces).toEqual([
      expect.objectContaining({
        tipo: "fuera_del_plan",
        item_afectado: "PAY-1",
        modulos: ["src/checkout"],
        archivos: ["src/checkout/total.ts"],
      }),
    ]);
    expect(cruce.cruces[0].motivo).toContain("src/checkout");
    // Los módulos propios no alertan.
    expect(
      (await call("check_overlap", { paths: ["src/cart/a.ts"], item_id: "PAY-2" })).structuredContent.cruces,
    ).toEqual([]);
    expect((await call("check_overlap", { paths: [] })).structuredContent.code).toBe("VALIDATION");
  });

  it("HU-23: la rama creada con rama_sugerida queda vinculada sola a la tarea al sincronizar", async () => {
    await call("create_item", {
      titulo: "Pagos con Yape",
      tipo: "feature",
      modulos: ["src/payments"],
      tareas: [{ titulo: "API de cobro" }, { titulo: "Webhook de confirmación" }],
    });
    await call("claim_task", { item_id: "PAY-1", task_id: "T2" });
    const leer = async () => (await call("get_item", { id: "PAY-1" })).structuredContent;
    const antes = await leer();
    expect(antes.tareas[1]).toMatchObject({ rama: null, rama_sugerida: "feat/PAY-1-T2-webhook-de-confirmacion" });

    // El agente crea la rama con ese nombre y la sube.
    const rama = antes.tareas[1].rama_sugerida;
    gh.ramaTrabajo(rama, { autor: "ana", archivos: ["src/payments/webhook.ts"], fecha: new Date().toISOString() });
    await sincronizar(await contextoDe("glender222", "pagos-app", ana, "ui"));

    const despues = await leer();
    expect(despues.tareas.map((t: { rama: string | null }) => t.rama)).toEqual([null, rama]);
    expect(despues.ramas).toEqual([
      expect.objectContaining({ nombre: rama, url: `https://github.com/glender222/pagos-app/tree/${rama}` }),
    ]);
  });

  it("HU-24: si el proyecto nunca se pudo sincronizar lo dice, en vez de mostrar un plan vacío", async () => {
    gh.poner("docs/hub/config.yml", "clave: PAY\nrama_base: develop\n");
    await getDb().execute(sql`update proyectos set ultima_sync = null`);
    for (const [tool, args] of [
      ["list_items", {}],
      ["get_item", { id: "PAY-1" }],
      ["check_overlap", { paths: ["src/a.ts"] }],
    ] as const) {
      const r = await call(tool, args);
      expect(r).toMatchObject({ isError: true, structuredContent: { code: "CONFLICT" } });
      expect(r.structuredContent.message).toContain("La rama base `develop` no existe");
    }
  });

  it("link_branch: vincula y da ALREADY_LINKED si ya es de otro ítem", async () => {
    await call("create_item", { titulo: "A", tipo: "feature", modulos: ["src/a"] });
    await call("create_item", { titulo: "B", tipo: "feature", modulos: ["src/b"] });
    expect((await call("link_branch", { rama: "spike-x", item_id: "PAY-1" })).structuredContent).toEqual({ ok: true });
    expect((await call("link_branch", { rama: "spike-x", item_id: "PAY-2" })).structuredContent.code).toBe(
      "ALREADY_LINKED",
    );
  });
});
