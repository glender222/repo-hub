/**
 * Sprint 3 contra PostgreSQL real, con GitHub y OpenAI simulados: onboarding
 * (HU-16), invitaciones (HU-17), límites (HU-18), cancelar (HU-19) y ediciones
 * externas (HU-20).
 */
import { sql } from "drizzle-orm";
import { http, HttpResponse } from "msw";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cifrar } from "@/adapters/crypto";
import { cerrarDb, getDb } from "@/adapters/db/client";
import { escribirItem } from "@/domain/markdown";
import { HUB_BOT, type Item } from "@/domain/schemas";
import { tablero } from "@/domain/vista";
import { getEnv } from "@/env";
import { contextoDe } from "@/services/contexto";
import { aceptarExterna, revertirExterna } from "@/services/externas";
import { aceptarInvitacion, crearInvitacion, invitacionVigente } from "@/services/invitaciones";
import { createItem, updateItem } from "@/services/items";
import { cargarProyecto } from "@/services/lectura";
import { registrarIngreso } from "@/services/miembros";
import { generarOnboarding, ultimoOnboarding } from "@/services/onboarding";
import { cambiarPlan, onboardingsDelMes } from "@/services/planes";
import { crearProyecto } from "@/services/proyectos";
import { sincronizar } from "@/services/sincronizacion";
import { githubFalso } from "./github-falso";
import { server } from "./setup";

type Persona = { id: number; handle: string };

describe.runIf(process.env.TEST_DATABASE)("Sprint 3 (integración)", () => {
  let gh: ReturnType<typeof githubFalso>;
  let owner: Persona;

  const persona = (githubId: number, handle: string) =>
    registrarIngreso({ githubId, handle, nombre: handle, avatarUrl: null });
  const crear = (repo = "pagos-app", plan: "gratis" | "team" = "gratis") =>
    crearProyecto({
      miembro: owner,
      repo: `glender222/${repo}`,
      clave: "PAY",
      plan,
      tokenCifrado: cifrar("gho_prueba", getEnv().ENCRYPTION_KEY),
    });
  const ctx = (p: Persona = owner) => contextoDe("glender222", "pagos-app", p, "ui");
  const cargar = async () => (await cargarProyecto("glender222", "pagos-app", owner))!;
  const nuevoItem = async (titulo: string) =>
    createItem(await ctx(), { titulo, tipo: "feature", modulos: [`src/${titulo}`], tareas: [{ titulo: "T" }] });

  beforeEach(async () => {
    await getDb().execute(
      sql`truncate actividad, items_indice, decisiones_indice, membresias, proyectos, miembros cascade`,
    );
    gh = githubFalso();
    server.use(...gh.handlers);
    owner = await persona(1, "glender222");
    await crear();
  });
  afterEach(() => vi.restoreAllMocks());
  afterAll(cerrarDb);

  describe("HU-16 · onboarding", () => {
    const pedidos: { model: string; input: string; text: { format: { type: string; strict: boolean } } }[] = [];
    const salida = (id: string) => ({
      que_se_construye: [{ item_id: id, resumen: "Cupones de descuento" }],
      decisiones: [],
      a_quien_preguntar: [{ modulo: "src/cupones", miembro: "glender222" }],
      por_donde_empezar: [{ texto: "Toma la tarea libre", item_id: id }],
    });
    /** Cada llamada responde con el siguiente ID; el último se repite. */
    const openai = (...ids: string[]) =>
      server.use(
        http.post("https://api.openai.com/v1/responses", async ({ request }) => {
          pedidos.push((await request.json()) as (typeof pedidos)[number]);
          const id = ids[Math.min(pedidos.length, ids.length) - 1]!;
          return HttpResponse.json({
            output: [
              { type: "reasoning" },
              { type: "message", content: [{ type: "output_text", text: JSON.stringify(salida(id)) }] },
            ],
          });
        }),
      );

    beforeEach(async () => {
      pedidos.length = 0;
      const env = getEnv();
      env.OPENAI_API_KEY = "sk-prueba";
      env.OPENAI_MODEL = "modelo-prueba";
      vi.spyOn(console, "error").mockImplementation(() => {});
      await nuevoItem("cupones");
    });

    it("se genera desde el índice con salida estructurada y se guarda", async () => {
      openai("PAY-1");
      await generarOnboarding(await ctx());
      expect(pedidos[0]).toMatchObject({
        model: "modelo-prueba",
        text: { format: { type: "json_schema", strict: true } },
      });
      expect(pedidos[0]!.input).toContain("PAY-1");
      const u = await ultimoOnboarding((await cargar()).id);
      expect(u).toMatchObject({ fuentesItems: 1, fuentesDecisiones: 0, modelo: "modelo-prueba" });
      expect(u!.datos.que_se_construye).toEqual([{ item_id: "PAY-1", resumen: "Cupones de descuento" }]);
    });

    it("descarta la respuesta con un ID inexistente, pide otra y solo cuenta la buena", async () => {
      openai("PAY-99", "PAY-1");
      await generarOnboarding(await ctx());
      expect(pedidos).toHaveLength(2);
      expect(pedidos[1]!.input).toContain("PAY-99 no existe");
      expect(await onboardingsDelMes((await cargar()).id)).toBe(1);
    });

    it("si insiste con IDs inexistentes no se guarda nada ni gasta cupo", async () => {
      openai("PAY-99");
      await expect(generarOnboarding(await ctx())).rejects.toThrow("se descartó");
      const { id } = await cargar();
      expect(await ultimoOnboarding(id)).toBeNull();
      expect(await onboardingsDelMes(id)).toBe(0);
    });

    it("Gratis: 5 al mes; los de otro mes no cuentan y Team no tiene límite", async () => {
      openai("PAY-1");
      const c = await ctx();
      for (let i = 0; i < 5; i++) await generarOnboarding(c);
      await expect(generarOnboarding(c)).rejects.toMatchObject({
        code: "NOT_ALLOWED",
        detalle: { limite: "onboardings" },
      });
      expect(pedidos).toHaveLength(5); // el sexto ni siquiera llama a OpenAI
      await cambiarPlan(c, "team");
      await generarOnboarding(c);
      await cambiarPlan(c, "gratis");
      await getDb().execute(sql`update onboardings set creado = now() - interval '40 days'`);
      await generarOnboarding(c);
      expect(await onboardingsDelMes(c.proyectoId)).toBe(1);
    });

    it("un error de OpenAI se explica sin filtrar la respuesta", async () => {
      server.use(
        http.post("https://api.openai.com/v1/responses", () =>
          HttpResponse.json(
            { error: { message: "Incorrect API key sk-prueba", code: "invalid_api_key" } },
            { status: 401 },
          ),
        ),
      );
      await expect(generarOnboarding(await ctx())).rejects.toThrow(
        "OpenAI rechazó la clave configurada en el servidor.",
      );
      expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("sk-prueba");
    });
  });

  describe("HU-17 · invitaciones", () => {
    it("el link vence en 7 días, no se guarda en claro y uno nuevo reemplaza al anterior", async () => {
      const a = await crearInvitacion(await ctx());
      expect(await invitacionVigente(a.token)).not.toBeNull();
      const dias = (n: number) => new Date(Date.now() + n * 24 * 36e5);
      expect(await invitacionVigente(a.token, dias(6.9))).not.toBeNull();
      expect(await invitacionVigente(a.token, dias(7.1))).toBeNull();
      const filas = await getDb().execute(sql`select * from invitaciones`);
      expect(JSON.stringify(filas.rows)).not.toContain(a.token);
      const b = await crearInvitacion(await ctx());
      expect(await invitacionVigente(a.token)).toBeNull();
      expect(await invitacionVigente(b.token)).not.toBeNull();
    });

    it("al aceptar se verifica el acceso al repo en GitHub", async () => {
      const { token } = await crearInvitacion(await ctx());
      const ana = await persona(2, "ana");
      await expect(aceptarInvitacion(token, ana)).rejects.toMatchObject({ code: "NOT_ALLOWED" });
      await expect(ctx(ana)).rejects.toMatchObject({ code: "NOT_FOUND" });
      gh.permisos.set("ana", "write");
      expect(await aceptarInvitacion(token, ana)).toEqual({ owner: "glender222", repo: "pagos-app" });
      expect((await ctx(ana)).esOwner).toBe(false);
      await aceptarInvitacion(token, ana); // abrir el link otra vez no duplica nada
      expect((await cargar()).proyecto.datos.miembros).toHaveLength(2);
    });

    it("vencida → NOT_FOUND; un miembro no puede invitar", async () => {
      const { token } = await crearInvitacion(await ctx());
      const ana = await persona(2, "ana");
      gh.permisos.set("ana", "read");
      await aceptarInvitacion(token, ana);
      await expect(crearInvitacion(await ctx(ana))).rejects.toMatchObject({ code: "NOT_ALLOWED" });
      await getDb().execute(sql`update invitaciones set vence = now() - interval '1 minute'`);
      await expect(aceptarInvitacion(token, await persona(3, "beto"))).rejects.toMatchObject({ code: "NOT_FOUND" });
    });
  });

  describe("HU-18 · límites del plan Gratis", () => {
    it("5 miembros, aunque dos acepten a la vez; con Team entran más", async () => {
      const { token } = await crearInvitacion(await ctx());
      const gente = await Promise.all([2, 3, 4, 5, 6].map((n) => persona(n, `dev${n}`)));
      gente.forEach((g) => gh.permisos.set(g.handle, "write"));
      for (const g of gente.slice(0, 3)) await aceptarInvitacion(token, g);
      const r = await Promise.allSettled(gente.slice(3).map((g) => aceptarInvitacion(token, g)));
      expect(r.map((x) => x.status).sort()).toEqual(["fulfilled", "rejected"]);
      await expect(crearInvitacion(await ctx())).rejects.toMatchObject({ detalle: { limite: "miembros" } });

      await cambiarPlan(await ctx(), "team");
      for (const g of gente) await aceptarInvitacion(token, g);
      expect((await cargar()).proyecto.datos.miembros).toHaveLength(6);
      await expect(cambiarPlan(await ctx(), "gratis")).rejects.toMatchObject({ code: "NOT_ALLOWED" });
    });

    it("1 proyecto por owner: el segundo se rechaza sin tocar el repo, salvo con Team", async () => {
      const otro = githubFalso("glender222", "otro");
      server.use(...otro.handlers);
      await expect(crear("otro")).rejects.toMatchObject({ code: "NOT_ALLOWED", detalle: { limite: "proyectos" } });
      expect(otro.commits).toEqual([]);
      expect(await crear("otro", "team")).toMatchObject({ nombre: "otro", conexion: { hub: "creada" } });
    });

    it("solo el owner cambia el plan", async () => {
      const { token } = await crearInvitacion(await ctx());
      const ana = await persona(2, "ana");
      gh.permisos.set("ana", "write");
      await aceptarInvitacion(token, ana);
      await expect(cambiarPlan(await ctx(ana), "team")).rejects.toMatchObject({ code: "NOT_ALLOWED" });
    });
  });

  it("HU-19 · un ítem cancelado sale del tablero y su ID no se reutiliza", async () => {
    await nuevoItem("uno");
    await updateItem(await ctx(), { id: "PAY-1", cambios: { estado: "cancelada" } });
    const t = tablero((await cargar()).proyecto);
    expect(t.columnas.flatMap((c) => c.items)).toEqual([]);
    expect(t.canceladas.map((i) => i.id)).toEqual(["PAY-1"]);
    expect((await nuevoItem("dos")).id).toBe("PAY-2");
  });

  describe("HU-20 · edición externa", () => {
    const RUTA = "docs/hub/items/PAY-1.md";
    const editado = (p: Partial<Item> = {}) =>
      escribirItem({
        id: "PAY-1",
        tipo: "feature",
        titulo: "Cambiado a mano",
        estado: "en_curso",
        owner: "glender222",
        modulos: ["src/uno"],
        tareas: [],
        ramas_vinculadas: [],
        descripcion: "",
        ...p,
      });

    beforeEach(async () => {
      await nuevoItem("uno");
      await sincronizar(await ctx());
    });

    it("los commits de hub-bot no alertan; uno ajeno sí, una sola vez", async () => {
      expect((await cargar()).externas).toEqual([]);
      const sha = gh.editarFuera("ana", { [RUTA]: editado() }, "Retoco el título");
      expect((await sincronizar(await ctx())).externas).toBe(1);
      expect((await sincronizar(await ctx())).externas).toBe(0);
      expect((await cargar()).externas).toEqual([
        { sha, autor: "ana", mensaje: "Retoco el título", archivos: [RUTA], cumple: true },
      ]);
    });

    it("Aceptar cierra la alerta y deja el cambio", async () => {
      const sha = gh.editarFuera("ana", { [RUTA]: editado() });
      await sincronizar(await ctx());
      const antes = gh.historia.length;
      await aceptarExterna(await ctx(), sha);
      const c = await cargar();
      expect(c.externas).toEqual([]);
      expect(c.proyecto.datos.items[0]!.titulo).toBe("Cambiado a mano");
      expect(gh.historia).toHaveLength(antes);
    });

    it("si no cumple el esquema no se puede aceptar; Revertir devuelve todo con un commit de hub-bot", async () => {
      const original = gh.contenido(RUTA)!;
      const sha = gh.editarFuera("ana", { [RUTA]: "---\nid: PAY-1\nestado: inventado\n---\n", "notas.txt": "hola" });
      await sincronizar(await ctx());
      expect((await cargar()).externas[0]!.cumple).toBe(false);
      await expect(aceptarExterna(await ctx(), sha)).rejects.toMatchObject({ code: "VALIDATION" });

      await revertirExterna(await ctx(), sha);
      expect(gh.contenido(RUTA)).toBe(original);
      expect(gh.contenido("notas.txt")).toBeUndefined();
      expect(gh.historia.at(-1)).toMatchObject({
        author: HUB_BOT,
        parents: [sha],
        message: `revert_external ${sha.slice(0, 7)}\n\nActor: glender222 via ui`,
      });
      const c = await cargar();
      expect(c.externas).toEqual([]);
      expect(c.invalidos).toEqual([]);
      expect(c.proyecto.datos.items[0]!.titulo).toBe("uno");
    });

    it("revertir un borrado recupera el archivo", async () => {
      const original = gh.contenido(RUTA)!;
      const sha = gh.editarFuera("ana", { [RUTA]: null });
      await sincronizar(await ctx());
      expect((await cargar()).proyecto.datos.items).toEqual([]);
      await revertirExterna(await ctx(), sha);
      expect(gh.contenido(RUTA)).toBe(original);
      expect((await cargar()).proyecto.datos.items).toHaveLength(1);
    });

    it("no pisa lo que se escribió después: CONFLICT, y la alerta sigue abierta", async () => {
      const sha = gh.editarFuera("ana", { [RUTA]: editado() });
      await sincronizar(await ctx());
      await updateItem(await ctx(), { id: "PAY-1", cambios: { titulo: "Más nuevo" } });
      await expect(revertirExterna(await ctx(), sha)).rejects.toMatchObject({ code: "CONFLICT" });
      expect(gh.contenido(RUTA)).toContain("Más nuevo");
      expect((await cargar()).externas).toHaveLength(1);
    });

    it("solo el owner la resuelve", async () => {
      const { token } = await crearInvitacion(await ctx());
      const ana = await persona(2, "ana");
      gh.permisos.set("ana", "write");
      await aceptarInvitacion(token, ana);
      const sha = gh.editarFuera("ana", { [RUTA]: editado() });
      await sincronizar(await ctx());
      await expect(aceptarExterna(await ctx(ana), sha)).rejects.toMatchObject({ code: "NOT_ALLOWED" });
      await expect(revertirExterna(await ctx(ana), sha)).rejects.toMatchObject({ code: "NOT_ALLOWED" });
    });
  });
});
