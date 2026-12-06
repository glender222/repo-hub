/** HU-03: cada acción es un commit seguro de un solo archivo en la rama hub. */
import { beforeEach, describe, expect, it } from "vitest";
import { MAX_INTENTOS, mensajeCommit, RamaHub, siguienteNumero } from "@/adapters/github/rama-hub";
import { HubError } from "@/domain/errores";
import { escribirItem, leerItem } from "@/domain/markdown";
import type { Item } from "@/domain/schemas";
import { githubFalso } from "./github-falso";
import { server } from "./setup";

const ACTOR = { miembro: "ana", via: "ui" as const };
const ITEM: Item = {
  id: "PAY-1",
  tipo: "feature",
  titulo: "Primero",
  estado: "propuesta",
  owner: "ana",
  modulos: ["src/a"],
  tareas: [{ id: "T1", titulo: "Hacer", asignado: null, hecha: false, depende_de: null }],
  ramas_vinculadas: [],
  descripcion: "",
};

let gh: ReturnType<typeof githubFalso>;
let hub: RamaHub;

beforeEach(() => {
  gh = githubFalso();
  server.use(...gh.handlers);
  hub = RamaHub.conToken("token-de-prueba", { owner: "glender222", repo: "pagos-app" });
});

describe("mensaje de commit", () => {
  it("<acción> <ID> y el trailer con el actor real", () => {
    expect(mensajeCommit("claim_task", "PAY-12/T1", ACTOR)).toBe("claim_task PAY-12/T1\n\nActor: ana via ui");
    expect(mensajeCommit("record_decision", "DEC-4", { miembro: "beto", via: "mcp" })).toBe(
      "record_decision DEC-4\n\nActor: beto via mcp",
    );
  });
});

describe("leer y listar", () => {
  it("lee un archivo y devuelve null si no existe", async () => {
    gh.poner("docs/hub/items/PAY-1.md", escribirItem(ITEM));
    const f = await hub.leer("docs/hub/items/PAY-1.md");
    expect(leerItem(f!.contenido)).toEqual(ITEM);
    expect(await hub.leer("docs/hub/items/PAY-99.md")).toBeNull();
  });

  it("lista una carpeta (vacía si no existe)", async () => {
    gh.poner("docs/hub/items/PAY-1.md", "x");
    gh.poner("docs/hub/items/PAY-10.md", "y");
    gh.poner("docs/hub/decisions/DEC-1.md", "z");
    expect((await hub.listar("docs/hub/items")).map((f) => f.nombre).sort()).toEqual(["PAY-1.md", "PAY-10.md"]);
    expect(await hub.listar("docs/hub/nada")).toEqual([]);
  });
});

describe("actualizar con control de versión", () => {
  const RUTA = "docs/hub/items/PAY-1.md";
  const tomar = (actual: { contenido: string } | null) => {
    const item = leerItem(actual!.contenido);
    return escribirItem({ ...item, tareas: item.tareas.map((t) => ({ ...t, asignado: "ana" })) });
  };

  beforeEach(() => gh.poner(RUTA, escribirItem(ITEM)));

  it("escribe un commit con autor hub-bot y el actor en el trailer", async () => {
    await hub.actualizar(RUTA, mensajeCommit("claim_task", "PAY-1/T1", ACTOR), tomar);
    expect(gh.commits).toHaveLength(1);
    expect(gh.commits[0]).toMatchObject({
      ruta: RUTA,
      mensaje: "claim_task PAY-1/T1\n\nActor: ana via ui",
      autor: { name: "hub-bot", email: "hub-bot@glendervargas.me" },
    });
    expect(leerItem(gh.contenido(RUTA)!).tareas[0]!.asignado).toBe("ana");
  });

  it("si el archivo cambió entretanto, relee y reintenta", async () => {
    gh.interferir(RUTA, 2);
    await hub.actualizar(RUTA, "claim_task PAY-1/T1", (actual) => {
      // Lo que otro escribió se conserva: partimos de la versión releída.
      return actual!.contenido.replace("titulo: Primero", "titulo: Primero (editado)");
    });
    expect(gh.commits).toHaveLength(1);
    expect(gh.contenido(RUTA)).toContain("titulo: Primero (editado)");
    expect(gh.contenido(RUTA)).toContain("otra escritura");
  });

  it(`tras ${MAX_INTENTOS} conflictos seguidos, CONFLICT`, async () => {
    gh.interferir(RUTA, MAX_INTENTOS);
    const p = hub.actualizar(RUTA, "x", tomar);
    await expect(p).rejects.toBeInstanceOf(HubError);
    await expect(p).rejects.toMatchObject({ code: "CONFLICT" });
    expect(gh.commits).toHaveLength(0);
  });

  it("un .md que no cumple el esquema no se escribe", async () => {
    const p = hub.actualizar(RUTA, "x", () => escribirItem({ ...ITEM, estado: "bloqueado" as Item["estado"] }));
    await expect(p).rejects.toThrow(/estado/);
    expect(gh.commits).toHaveLength(0);
  });

  it("los errores del dominio cortan sin escribir", async () => {
    const p = hub.actualizar(RUTA, "x", () => {
      throw new HubError("TASK_TAKEN", "T1 ya está tomada");
    });
    await expect(p).rejects.toMatchObject({ code: "TASK_TAKEN" });
    expect(gh.commits).toHaveLength(0);
  });
});

describe("crear con ID nuevo", () => {
  it("siguiente = máximo + 1, contando cancelados y huecos", () => {
    expect(siguienteNumero([], "PAY")).toBe(1);
    expect(siguienteNumero(["PAY-8.md", "PAY-14.md", "PAY-10.md", "README.md", "PAY-x.md"], "PAY")).toBe(15);
    expect(siguienteNumero(["DEC-2.md", "DEC-3.md"], "DEC")).toBe(4);
  });

  it("solo si no existe: si el número ya está tomado, usa el siguiente", async () => {
    gh.poner("docs/hub/items/PAY-15.md", "ocupado por otra escritura");
    const r = await hub.crearConId({
      primerNumero: 15,
      ruta: (n) => `docs/hub/items/PAY-${n}.md`,
      generar: (n) => ({ contenido: escribirItem({ ...ITEM, id: `PAY-${n}` }), mensaje: `create_item PAY-${n}` }),
    });
    expect(r.numero).toBe(16);
    expect(gh.contenido("docs/hub/items/PAY-15.md")).toBe("ocupado por otra escritura");
    expect(leerItem(gh.contenido("docs/hub/items/PAY-16.md")!).id).toBe("PAY-16");
    expect(gh.commits.map((c) => c.mensaje)).toEqual(["create_item PAY-16"]);
  });
});
