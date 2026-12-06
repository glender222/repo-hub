/**
 * HU-08 (sincronizar), HU-09 (vincular) y HU-10 (cruces) contra la base real y
 * el GitHub falso: el índice se reconstruye desde la rama hub y las ramas/PRs
 * del repo quedan vinculadas a sus ítems.
 */
import { sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { cifrar } from "@/adapters/crypto";
import { cerrarDb, getDb } from "@/adapters/db/client";
import { escribirItem } from "@/domain/markdown";
import type { Item } from "@/domain/schemas";
import { getEnv } from "@/env";
import { contextoDe } from "@/services/contexto";
import { createItem } from "@/services/items";
import { createItemFromBranch, ignoreBranch, linkBranch } from "@/services/ramas";
import { descartarCruce } from "@/services/alertas";
import { leerConfig, leerItem } from "@/domain/markdown";
import { cargarProyecto } from "@/services/lectura";
import { registrarIngreso } from "@/services/miembros";
import { crearProyecto } from "@/services/proyectos";
import { sincronizar } from "@/services/sincronizacion";
import { githubFalso } from "./github-falso";
import { server } from "./setup";

const hace = (horas: number) => new Date(Date.now() - horas * 36e5).toISOString();

function item(id: string, p: Partial<Item> = {}): string {
  return escribirItem({
    id,
    tipo: "feature",
    titulo: id,
    estado: "en_curso",
    owner: "glender222",
    modulos: [],
    tareas: [],
    ramas_vinculadas: [],
    descripcion: "",
    ...p,
  });
}

describe.runIf(process.env.TEST_DATABASE)("sincronización (integración)", () => {
  let gh: ReturnType<typeof githubFalso>;
  let owner: { id: number; handle: string };

  beforeEach(async () => {
    await getDb().execute(
      sql`truncate actividad, items_indice, decisiones_indice, membresias, proyectos, miembros cascade`,
    );
    gh = githubFalso();
    server.use(...gh.handlers);
    owner = await registrarIngreso({ githubId: 1, handle: "glender222", nombre: "Glender", avatarUrl: null });
    await crearProyecto({
      miembro: owner,
      repo: "glender222/pagos-app",
      clave: "PAY",
      plan: "gratis",
      tokenCifrado: cifrar("gho_prueba", getEnv().ENCRYPTION_KEY),
    });
  });

  afterAll(cerrarDb);

  const ctx = () => contextoDe("glender222", "pagos-app", owner, "ui");
  const cargar = async () => (await cargarProyecto("glender222", "pagos-app", owner))!;

  it("crear el proyecto ya sincroniza: el tablero arranca con las ramas que existían", async () => {
    await getDb().execute(sql`truncate proyectos cascade`);
    gh.ramaTrabajo("feat/algo", { autor: "glender222", archivos: ["src/a.ts"], fecha: hace(1) });
    await crearProyecto({
      miembro: owner,
      repo: "glender222/pagos-app",
      clave: "PAY",
      plan: "gratis",
      tokenCifrado: cifrar("gho_prueba", getEnv().ENCRYPTION_KEY),
    });
    const c = await cargar();
    expect(c.proyecto.sinVincular.map((r) => r.nombre)).toEqual(["feat/algo"]);
    expect(c.proyecto.datos.ultimaSync).not.toBeNull();
  });

  it("reconstruye el índice de la rama hub y trae ramas y PRs vinculados a sus ítems", async () => {
    gh.poner(
      "docs/hub/items/PAY-12.md",
      item("PAY-12", { modulos: ["src/payments", "src/checkout"], ramas_vinculadas: ["spike-qr"] }),
    );
    gh.poner("docs/hub/items/PAY-13.md", item("PAY-13", { estado: "propuesta", modulos: ["src/checkout"] }));
    gh.ramaTrabajo("feat/pay-12-api", { autor: "ana", archivos: ["src/payments/yape.ts"], fecha: hace(1) });
    gh.ramaTrabajo("spike-qr", { autor: "ana", archivos: ["src/payments/qr.ts"], fecha: hace(2) });
    gh.ramaTrabajo("hotfix/checkout-fix", {
      autor: "glender222",
      archivos: ["src/checkout/total.ts", "src/lib/log.ts"],
      fecha: hace(3),
    });
    gh.ramaTrabajo("chore/logging", { autor: "ana", archivos: ["src/lib/log.ts"], fecha: hace(5) });
    gh.prTrabajo({
      numero: 45,
      rama: "chore/logging",
      titulo: "Mejoras de logging",
      autor: "ana",
      estado: "abierto",
      actualizado: hace(4),
      archivos: ["src/lib/log.ts"],
    });

    const inicio = Date.now();
    const r = await sincronizar(await ctx());
    expect(Date.now() - inicio).toBeLessThan(10_000);
    expect(r).toMatchObject({ items: 2, ramas: 4, vinculadas: 2, invalidos: [] });

    const { proyecto, invalidos } = await cargar();
    expect(invalidos).toEqual([]);
    expect(proyecto.datos.items.map((i) => i.id)).toEqual(["PAY-12", "PAY-13"]);
    // ID sin distinguir mayúsculas y lista explícita; una rama con PR es una sola fila.
    expect(Object.fromEntries(proyecto.ramas.map((x) => [x.nombre, x.item]))).toEqual({
      "feat/pay-12-api": "PAY-12",
      "spike-qr": "PAY-12",
      "hotfix/checkout-fix": null,
      "chore/logging": null,
    });
    expect(proyecto.ramas.find((x) => x.nombre === "chore/logging")!.pr).toEqual({
      numero: 45,
      titulo: "Mejoras de logging",
      estado: "abierto",
    });
    // HU-10: la rama sin ítem que toca src/checkout avisa a PAY-12 y PAY-13, con motivo.
    expect(proyecto.avisos).toEqual([
      expect.objectContaining({ rama: "hotfix/checkout-fix", tipo: "sin_item", items: ["PAY-12", "PAY-13"] }),
    ]);
    expect(proyecto.cruces[0]!.motivo).toBe(
      "hotfix/checkout-fix (sin ítem, de Glender) toca src/checkout, módulo de PAY-12",
    );
    expect(proyecto.datos.actividad[0]).toMatchObject({
      accion: "sync",
      descripcion: "Sincronización: 2 ramas vinculadas",
      via: "sistema",
    });
  });

  it("las escrituras de la app actualizan el índice sin sincronizar; lo borrado fuera se va al sincronizar", async () => {
    const c = await ctx();
    await createItem(c, {
      titulo: "Cupones",
      tipo: "feature",
      modulos: ["src/checkout"],
      tareas: [{ titulo: "Modelo" }],
    });
    expect((await cargar()).proyecto.datos.items.map((i) => i.id)).toEqual(["PAY-1"]);

    gh.archivos.delete("docs/hub/items/PAY-1.md");
    gh.poner("docs/hub/items/PAY-2.md", "---\nid: PAY-2\nestado: inventado\n---\n");
    await sincronizar(c);
    const { proyecto, invalidos } = await cargar();
    expect(proyecto.datos.items).toEqual([]);
    expect(invalidos).toEqual(["docs/hub/items/PAY-2.md"]);
  });

  it("una rama que ya no existe desaparece al sincronizar", async () => {
    gh.ramaTrabajo("feat/temporal", { autor: "ana", archivos: ["src/x.ts"], fecha: hace(1) });
    await sincronizar(await ctx());
    expect((await cargar()).proyecto.ramas.map((r) => r.nombre)).toEqual(["feat/temporal"]);
    gh.borrarRama("feat/temporal");
    await sincronizar(await ctx());
    expect((await cargar()).proyecto.ramas).toEqual([]);
  });

  describe("HU-11 · bandeja Sin vincular", () => {
    beforeEach(async () => {
      gh.poner("docs/hub/items/PAY-12.md", item("PAY-12", { modulos: ["src/checkout"] }));
      gh.ramaTrabajo("hotfix/checkout-fix", {
        autor: "glender222",
        archivos: ["src/checkout/total.ts"],
        fecha: hace(1),
      });
      await sincronizar(await ctx());
      gh.commits.length = 0;
    });

    it("asignar la rama a un ítem: commit en la rama hub y deja de estar sin vincular", async () => {
      expect((await cargar()).proyecto.sinVincular.map((r) => r.nombre)).toEqual(["hotfix/checkout-fix"]);
      await linkBranch(await ctx(), { item_id: "PAY-12", rama: "hotfix/checkout-fix" });
      expect(gh.commits.map((c) => c.mensaje)).toEqual([
        "link_branch PAY-12 hotfix/checkout-fix\n\nActor: glender222 via ui",
      ]);
      expect(leerItem(gh.contenido("docs/hub/items/PAY-12.md")!).ramas_vinculadas).toEqual(["hotfix/checkout-fix"]);
      const { proyecto } = await cargar();
      expect(proyecto.sinVincular).toEqual([]);
      expect(proyecto.avisos).toEqual([]); // ahora es trabajo del propio ítem
    });

    it("crear un ítem desde la rama: un solo commit con la rama ya vinculada", async () => {
      const r = await createItemFromBranch(await ctx(), {
        rama: "hotfix/checkout-fix",
        titulo: "Checkout fix",
        tipo: "bug",
        modulos: ["src/checkout"],
      });
      expect(r.id).toBe("PAY-13");
      expect(gh.commits).toHaveLength(1);
      expect(leerItem(gh.contenido("docs/hub/items/PAY-13.md")!).ramas_vinculadas).toEqual(["hotfix/checkout-fix"]);
      expect((await cargar()).proyecto.ramas[0]!.item).toBe("PAY-13");
    });

    it("ignorar agrega la rama a ramas_ignoradas con un commit y sale de la bandeja", async () => {
      await ignoreBranch(await ctx(), { rama: "hotfix/checkout-fix" });
      expect(gh.commits.map((c) => [c.ruta, c.mensaje])).toEqual([
        ["docs/hub/config.yml", "ignore_branch hotfix/checkout-fix\n\nActor: glender222 via ui"],
      ]);
      expect(leerConfig(gh.contenido("docs/hub/config.yml")!).ramas_ignoradas).toEqual(["hotfix/checkout-fix"]);
      const { proyecto } = await cargar();
      expect(proyecto.sinVincular).toEqual([]);
      expect(proyecto.avisos).toEqual([]);
    });

    it("HU-10: una alerta descartada no vuelve a aparecer, aunque se sincronice de nuevo", async () => {
      expect((await cargar()).proyecto.avisos).toHaveLength(1);
      await descartarCruce(await ctx(), { rama: "hotfix/checkout-fix", items: ["PAY-12"] });
      await sincronizar(await ctx());
      expect((await cargar()).proyecto.avisos).toEqual([]);
      // Si la misma rama entra en el módulo de otro ítem, sí avisa.
      gh.poner("docs/hub/items/PAY-14.md", item("PAY-14", { modulos: ["src/checkout"] }));
      await sincronizar(await ctx());
      expect((await cargar()).proyecto.avisos.map((a) => a.items)).toEqual([["PAY-14"]]);
    });
  });
});
