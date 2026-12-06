/** HU-06 · record_decision: docs/hub/decisions/DEC-N.md con `item`. */
import "server-only";
import { mensajeCommit, siguienteNumero } from "@/adapters/github/rama-hub";
import { HubError } from "@/domain/errores";
import { ArchivoInvalido, escribirDecision, leerDecision } from "@/domain/markdown";
import { RUTAS } from "@/domain/rutas";
import { Decision, toolInputs } from "@/domain/schemas";
import { itemOFallar, registrarActividad, type Contexto } from "./contexto";
import { indexarDecision } from "./sincronizacion";

/** Fecha de hoy en Lima (AAAA-MM-DD). */
export function hoy(ahora = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" }).format(ahora);
}

export async function recordDecision(ctx: Contexto, input: unknown): Promise<{ id: string; sha: string }> {
  const e = toolInputs.record_decision.safeParse(input);
  if (!e.success) throw new HubError("VALIDATION", e.error.issues.map((i) => i.message).join("; "));
  const d = e.data;
  await itemOFallar(ctx, d.item_id); // NOT_FOUND si el ítem no existe

  const generar = (n: number) => {
    const id = `DEC-${n}`;
    const decision = Decision.parse({
      id,
      item: d.item_id,
      titulo: d.titulo.trim(),
      autor: ctx.actor.miembro,
      fecha: hoy(),
      contexto: d.contexto.trim(),
      decision: d.decision.trim(),
    });
    try {
      return { contenido: escribirDecision(decision), mensaje: mensajeCommit("record_decision", id, ctx.actor) };
    } catch (err) {
      if (err instanceof ArchivoInvalido) throw new HubError("VALIDATION", err.message);
      throw err;
    }
  };
  generar(1); // valida antes de tocar GitHub

  const existentes = (await ctx.hub.listar(RUTAS.decisiones)).map((f) => f.nombre);
  const r = await ctx.hub.crearConId({
    primerNumero: siguienteNumero(existentes, "DEC"),
    ruta: (n) => RUTAS.decision(`DEC-${n}`),
    generar,
  });
  const id = `DEC-${r.numero}`;
  await indexarDecision(ctx.proyectoId, leerDecision(r.contenido), r.sha);
  await registrarActividad(ctx, {
    accion: "record_decision",
    descripcion: `registró ${id}`,
    itemId: d.item_id,
    decisionId: id,
    sha: r.commit,
  });
  return { id, sha: r.commit };
}
