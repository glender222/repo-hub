/**
 * HU-10 · Descartar una alerta de cruce. Se recuerda por (tipo, rama, ítem
 * afectado): si la rama vuelve a tocar ese módulo no se reabre; si toca otro
 * ítem, sí avisa. La resolución es automática: un cruce que ya no existe no se muestra.
 */
import "server-only";
import { eq } from "drizzle-orm";
import { getDb } from "@/adapters/db/client";
import { alertasDescartadas } from "@/adapters/db/schema";
import { HubError } from "@/domain/errores";
import { claveDeAlerta } from "@/domain/schemas";
import type { Contexto } from "./contexto";

export async function descartarCruce(ctx: Contexto, input: { rama: string; items: string[] }) {
  if (!input.rama || input.items.length === 0) throw new HubError("VALIDATION", "Falta la rama o los ítems del cruce");
  const claves = input.items.map((item_afectado) =>
    claveDeAlerta({
      tipo: "cruce",
      cruce: { tipo: "sin_item", rama: input.rama, item_afectado, modulos: [], archivos: [], motivo: "" },
    }),
  );
  await getDb()
    .insert(alertasDescartadas)
    .values(claves.map((clave) => ({ proyectoId: ctx.proyectoId, clave, miembroId: ctx.miembroId })))
    .onConflictDoNothing();
  return { descartadas: claves.length };
}

export async function clavesDescartadas(proyectoId: number): Promise<string[]> {
  const filas = await getDb()
    .select({ clave: alertasDescartadas.clave })
    .from(alertasDescartadas)
    .where(eq(alertasDescartadas.proyectoId, proyectoId));
  return filas.map((f) => f.clave);
}
