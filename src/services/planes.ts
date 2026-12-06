/** HU-18 · Uso del plan y cambio de plan (el cobro es simulado: no se piden datos de pago). */
import "server-only";
import { and, count, eq, gte, ne, sql } from "drizzle-orm";
import { getDb } from "@/adapters/db/client";
import { membresias, onboardings, proyectos } from "@/adapters/db/schema";
import { HubError } from "@/domain/errores";
import { exigirCupo, LIMITES_GRATIS, type Plan } from "@/domain/planes";
import type { Contexto } from "./contexto";

type Db = ReturnType<typeof getDb>;
/** La base o una transacción. */
export type Ejecutor = Db | Parameters<Parameters<Db["transaction"]>[0]>[0];

export async function proyectosGratisDe(miembroId: number, db: Ejecutor = getDb(), excepto = 0) {
  const [r] = await db
    .select({ n: count() })
    .from(proyectos)
    .where(and(eq(proyectos.ownerId, miembroId), eq(proyectos.plan, "gratis"), ne(proyectos.id, excepto)));
  return r!.n;
}

export async function contarMiembros(proyectoId: number, db: Ejecutor = getDb()) {
  const [r] = await db.select({ n: count() }).from(membresias).where(eq(membresias.proyectoId, proyectoId));
  return r!.n;
}

/** Onboardings generados en el mes calendario (hora de Lima). */
export async function onboardingsDelMes(proyectoId: number, db: Ejecutor = getDb()) {
  const inicio = sql`date_trunc('month', now() at time zone 'America/Lima') at time zone 'America/Lima'`;
  const [r] = await db
    .select({ n: count() })
    .from(onboardings)
    .where(and(eq(onboardings.proyectoId, proyectoId), gte(onboardings.creado, inicio)));
  return r!.n;
}

/** Bloquea la fila del proyecto: dos altas simultáneas no pueden pasar juntas el límite. */
export async function planConBloqueo(proyectoId: number, tx: Ejecutor): Promise<Plan> {
  const [p] = await tx
    .select({ plan: proyectos.plan })
    .from(proyectos)
    .where(eq(proyectos.id, proyectoId))
    .for("update");
  if (!p) throw new HubError("NOT_FOUND", "El proyecto ya no existe");
  return p.plan;
}

export async function cambiarPlan(ctx: Contexto, plan: Plan) {
  if (!ctx.esOwner) throw new HubError("NOT_ALLOWED", "Solo el owner del proyecto puede cambiar el plan");
  await getDb().transaction(async (tx) => {
    await planConBloqueo(ctx.proyectoId, tx);
    if (plan === "gratis") {
      const miembros = await contarMiembros(ctx.proyectoId, tx);
      if (miembros > LIMITES_GRATIS.miembros) {
        throw new HubError("NOT_ALLOWED", `El proyecto tiene ${miembros} miembros y el plan Gratis admite 5`);
      }
      exigirCupo("gratis", "proyectos", await proyectosGratisDe(ctx.miembroId, tx, ctx.proyectoId));
    }
    await tx.update(proyectos).set({ plan }).where(eq(proyectos.id, ctx.proyectoId));
  });
}
