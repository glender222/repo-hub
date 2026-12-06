/**
 * HU-16 · Onboarding con IA. Se genera desde el índice y se valida contra él.
 * Una respuesta que menciona algo inexistente se descarta y se pide otra, una
 * sola vez. Solo cuentan para el límite del plan las que se guardan.
 */
import "server-only";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/adapters/db/client";
import { onboardings } from "@/adapters/db/schema";
import { ErrorIA, generarJson } from "@/adapters/openai/cliente";
import { HubError } from "@/domain/errores";
import { ESQUEMA_SALIDA, fuentesOnboarding, INSTRUCCIONES, validarOnboarding } from "@/domain/onboarding";
import { exigirCupo } from "@/domain/planes";
import type { Onboarding } from "@/domain/schemas";
import { getEnv } from "@/env";
import type { Contexto } from "./contexto";
import { cargarProyecto } from "./lectura";
import { onboardingsDelMes, planConBloqueo } from "./planes";

const INTENTOS = 2;

export async function ultimoOnboarding(proyectoId: number) {
  const [fila] = await getDb()
    .select()
    .from(onboardings)
    .where(eq(onboardings.proyectoId, proyectoId))
    .orderBy(desc(onboardings.creado), desc(onboardings.id))
    .limit(1);
  return fila ? { ...fila, datos: fila.datos as Onboarding } : null;
}

export async function generarOnboarding(ctx: Contexto) {
  const { OPENAI_API_KEY: apiKey, OPENAI_MODEL: modelo } = getEnv();
  if (!apiKey || !modelo) throw new ErrorIA("El onboarding con IA no está configurado en este servidor.");
  const cargado = await cargarProyecto(ctx.hub.repo.owner, ctx.hub.repo.repo, {
    id: ctx.miembroId,
    handle: ctx.actor.miembro,
  });
  if (!cargado) throw new HubError("NOT_FOUND", "No perteneces a este proyecto");
  exigirCupo(cargado.plan, "onboardings", await onboardingsDelMes(ctx.proyectoId));

  const fuentes = fuentesOnboarding(cargado.proyecto);
  if (fuentes.items.length === 0) {
    throw new HubError("VALIDATION", "Todavía no hay ítems en el proyecto: crea el primero y vuelve a intentarlo");
  }
  let problemas: string[] = [];
  for (let intento = 1; intento <= INTENTOS; intento++) {
    const salida = await generarJson({
      apiKey,
      modelo,
      instrucciones: INSTRUCCIONES,
      entrada:
        JSON.stringify(fuentes) +
        (problemas.length ? `\n\nTu respuesta anterior se descartó: ${problemas.join("; ")}. Corrígelo.` : ""),
      nombre: "onboarding",
      esquema: ESQUEMA_SALIDA,
    });
    const v = validarOnboarding(salida, fuentes);
    if (!v.ok) {
      problemas = v.problemas.slice(0, 10);
      continue;
    }
    await getDb().transaction(async (tx) => {
      // Otra generación pudo terminar entretanto: el límite se vuelve a mirar con la fila bloqueada.
      const plan = await planConBloqueo(ctx.proyectoId, tx);
      exigirCupo(plan, "onboardings", await onboardingsDelMes(ctx.proyectoId, tx));
      await tx.insert(onboardings).values({
        proyectoId: ctx.proyectoId,
        miembroId: ctx.miembroId,
        datos: v.datos,
        modelo,
        fuentesItems: fuentes.items.length,
        fuentesDecisiones: fuentes.decisiones.length,
      });
    });
    return v.datos;
  }
  console.error("onboarding descartado", problemas);
  throw new ErrorIA("El resumen mencionaba cosas que no existen en el proyecto, así que se descartó. Prueba de nuevo.");
}
