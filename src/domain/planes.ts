/** HU-18 · Límites del plan Gratis. El plan Team no tiene límites (el cobro es simulado en el prototipo). */
import { HubError } from "./errores";

export type Plan = "gratis" | "team";
export type Recurso = "proyectos" | "miembros" | "onboardings";

export const LIMITES_GRATIS: Record<Recurso, number> = { proyectos: 1, miembros: 5, onboardings: 5 };
export const PRECIO_TEAM = "US$6 por dev activo al mes";
export const DIAS_INVITACION = 7;

const EXPLICACION: Record<Recurso, string> = {
  proyectos: "El plan Gratis incluye 1 proyecto por owner y ya tienes uno.",
  miembros: "El plan Gratis admite 5 miembros y este proyecto ya los tiene.",
  onboardings: "El plan Gratis incluye 5 onboardings al mes y este proyecto ya los usó.",
};

export const enElLimite = (plan: Plan, recurso: Recurso, usados: number) =>
  plan === "gratis" && usados >= LIMITES_GRATIS[recurso];

/** Lanza NOT_ALLOWED con `detalle.limite` (la UI lo usa para ofrecer el plan Team). */
export function exigirCupo(plan: Plan, recurso: Recurso, usados: number) {
  if (!enElLimite(plan, recurso, usados)) return;
  throw new HubError("NOT_ALLOWED", `${EXPLICACION[recurso]} Con el plan Team no hay límite.`, { limite: recurso });
}
