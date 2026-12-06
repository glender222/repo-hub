/** HU-26 · DESIGN.md: como máximo una acción primaria por pantalla. */
import { beforeAll, describe, expect, it } from "vitest";
import { contextoDe } from "@/services/contexto";
import { crearInvitacion } from "@/services/invitaciones";
import { registrarIngreso } from "@/services/miembros";
import { abrir, accionesPrimarias, dialogos, tokenCifrado, type Sesion } from "./navegador";
import { proyectoReal } from "./proyecto";

let owner: Sesion;
let base: string;
let invitacion: string;

beforeAll(async () => {
  const p = await proyectoReal();
  owner = p.owner;
  base = p.base;
  invitacion = (await crearInvitacion(await contextoDe("glender222", "pagos-app", p.owner, "ui"))).token;
});

const COMUNES: [string, string[]][] = [
  ["", ["Nuevo ítem"]],
  ["/equipo", []],
  ["/sin-vincular?crear=hotfix%2Fcheckout-fix", ["Crear ítem"]],
  ["/ajustes", ["Guardar cambios"]],
];

describe("la demo", () => {
  it.each([...COMUNES, ["/onboarding", []], ["/items/PAY-12", ["Editar ítem"]]])("%s → %s", async (ruta, esperadas) => {
    expect(accionesPrimarias(await abrir(`/demo${ruta}`))).toEqual(esperadas.map((e) => expect.stringContaining(e)));
  });
});

describe("un proyecto real", () => {
  it.each([...COMUNES, ["/sin-vincular", []], ["/onboarding", ["Generar resumen"]], ["/items/PAY-1", ["Editar ítem"]]])(
    "%s → %s",
    async (ruta, esperadas) => {
      const pantalla = await abrir(base + ruta, owner);
      expect(accionesPrimarias(pantalla)).toEqual(esperadas.map((e) => expect.stringContaining(e)));
      for (const d of dialogos(pantalla)) expect(accionesPrimarias(d)).toHaveLength(1);
    },
  );
});

describe("fuera de un proyecto", () => {
  it("Login", async () => {
    expect(accionesPrimarias(await abrir("/"))).toEqual(["Entrar con GitHub"]);
  });

  it("Nuevo proyecto: dar acceso a los repos, elegir uno y conectarlo", async () => {
    expect(accionesPrimarias(await abrir("/nuevo", owner))).toEqual(["Dar acceso a mis repositorios"]);
    const conAcceso = { ...owner, repoToken: tokenCifrado() };
    expect(accionesPrimarias(await abrir("/nuevo", conAcceso))).toEqual([]);
    const elegido = await abrir("/nuevo?repo=glender222/api-legado", conAcceso);
    expect(accionesPrimarias(elegido)).toEqual(["Crear proyecto"]);
  });

  it("Aceptar invitación, sin sesión y con una cuenta que no es miembro", async () => {
    const ruta = `/invitacion/${invitacion}`;
    expect(accionesPrimarias(await abrir(ruta))).toEqual(["Entrar con GitHub para aceptar"]);
    const ana = await registrarIngreso({ githubId: 2, handle: "ana", nombre: "Ana", avatarUrl: null });
    expect(accionesPrimarias(await abrir(ruta, ana))).toEqual(["Unirme al proyecto"]);
  });
});
