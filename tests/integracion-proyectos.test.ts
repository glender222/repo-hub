/**
 * HU-02 + lectura del tablero, contra PostgreSQL real y GitHub falso.
 * Corre con TEST_DATABASE=1 (en la CI hay un PostgreSQL de servicio).
 */
import { sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { cifrar } from "@/adapters/crypto";
import { cerrarDb, getDb } from "@/adapters/db/client";
import { escribirItem } from "@/domain/markdown";
import { getEnv } from "@/env";
import { contextoDe } from "@/services/contexto";
import { registrarIngreso, ultimoProyecto } from "@/services/miembros";
import { sincronizar } from "@/services/sincronizacion";
import { cargarProyecto } from "@/services/lectura";
import { crearProyecto } from "@/services/proyectos";
import { githubFalso } from "./github-falso";
import { server } from "./setup";

describe.runIf(process.env.TEST_DATABASE)("proyectos (integración)", () => {
  let gh: ReturnType<typeof githubFalso>;
  let token: string;

  beforeEach(async () => {
    await getDb().execute(
      sql`truncate actividad, items_indice, decisiones_indice, membresias, proyectos, miembros cascade`,
    );
    gh = githubFalso();
    server.use(...gh.handlers);
    token = cifrar("gho_token_de_prueba", getEnv().ENCRYPTION_KEY);
  });

  afterAll(async () => {
    await cerrarDb();
  });

  const owner = () => registrarIngreso({ githubId: 1, handle: "glender222", nombre: "Glender", avatarUrl: null });

  it("crea el proyecto: rama hub, AGENTS.md, fila con el token cifrado y membresía de owner", async () => {
    const m = await owner();
    const r = await crearProyecto({
      miembro: m,
      repo: "glender222/pagos-app",
      clave: "pay",
      plan: "gratis",
      tokenCifrado: token,
    });
    expect(r).toEqual({ owner: "glender222", repo: "pagos-app", reutilizado: false });
    expect(gh.contenido("docs/hub/config.yml")).toContain("clave: PAY");
    expect(gh.contenido("AGENTS.md", "main")).toContain("repo-hub:start");

    const filas = await getDb().execute(sql`select clave, token_owner_cifrado from proyectos`);
    expect(filas.rows).toHaveLength(1);
    expect(filas.rows[0]!.clave).toBe("PAY");
    expect(filas.rows[0]!.token_owner_cifrado).toBe(token);
    expect(String(filas.rows[0]!.token_owner_cifrado)).not.toContain("gho_");
    expect(await ultimoProyecto(m.id)).toMatchObject({ repoOwner: "glender222", repoNombre: "pagos-app" });
  });

  it("es idempotente para el owner y da ALREADY_LINKED a otro usuario", async () => {
    const m = await owner();
    const datos = { repo: "glender222/pagos-app", clave: "PAY", plan: "gratis" as const, tokenCifrado: token };
    await crearProyecto({ miembro: m, ...datos });
    expect(await crearProyecto({ miembro: m, ...datos })).toMatchObject({ reutilizado: true });
    const otro = await registrarIngreso({ githubId: 2, handle: "ana", nombre: "Ana", avatarUrl: null });
    await expect(crearProyecto({ miembro: otro, ...datos })).rejects.toMatchObject({ code: "ALREADY_LINKED" });
  });

  it("valida la clave y el permiso de escritura", async () => {
    const m = await owner();
    const datos = { miembro: m, repo: "glender222/pagos-app", plan: "gratis" as const, tokenCifrado: token };
    await expect(crearProyecto({ ...datos, clave: "1AB" })).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(crearProyecto({ ...datos, repo: "sin-barra", clave: "PAY" })).rejects.toMatchObject({
      code: "VALIDATION",
    });
    gh.info.permissions = { push: false, admin: false };
    await expect(crearProyecto({ ...datos, clave: "PAY" })).rejects.toMatchObject({ code: "NOT_ALLOWED" });
    expect(gh.commits).toHaveLength(0);
  });

  it("el tablero lee el índice; lo de fuera de la app llega al sincronizar y los inválidos se avisan", async () => {
    const m = await owner();
    await crearProyecto({
      miembro: m,
      repo: "glender222/pagos-app",
      clave: "PAY",
      plan: "gratis",
      tokenCifrado: token,
    });
    gh.poner(
      "docs/hub/items/PAY-1.md",
      escribirItem({
        id: "PAY-1",
        tipo: "feature",
        titulo: "Primero",
        estado: "en_curso",
        owner: "glender222",
        modulos: ["src/a"],
        tareas: [{ id: "T1", titulo: "Hacer", asignado: "glender222", hecha: false, depende_de: null }],
        ramas_vinculadas: [],
        descripcion: "",
      }),
    );
    gh.poner("docs/hub/items/PAY-2.md", "---\nid: PAY-2\nestado: inventado\n---\n");

    // Escrito por fuera de la app: no está en el índice hasta sincronizar.
    expect((await cargarProyecto("glender222", "pagos-app", m))!.proyecto.datos.items).toEqual([]);
    await sincronizar(await contextoDe("glender222", "pagos-app", m, "ui"));

    const c = await cargarProyecto("GLENDER222", "pagos-app", m);
    expect(c!.proyecto.datos.items.map((i) => i.id)).toEqual(["PAY-1"]);
    expect(c!.invalidos).toEqual(["docs/hub/items/PAY-2.md"]);
    expect(c!.proyecto.miembro("glender222")).toMatchObject({ nombre: "Glender", rol: "owner" });

    const ajeno = await registrarIngreso({ githubId: 3, handle: "beto", nombre: null, avatarUrl: null });
    expect(await cargarProyecto("glender222", "pagos-app", ajeno)).toBeNull();
  });
});
