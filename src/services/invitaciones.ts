/**
 * HU-17 · Invitar por link. El token del link se muestra una vez y en la base
 * queda su sha256. Vence en 7 días; un link nuevo reemplaza al anterior. Al
 * aceptar se verifica en GitHub, con el token del owner, que la persona tenga
 * acceso al repo.
 */
import "server-only";
import { randomBytes } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "@/adapters/db/client";
import { actividad, invitaciones, membresias, miembros, proyectos } from "@/adapters/db/schema";
import { HubError } from "@/domain/errores";
import { DIAS_INVITACION, exigirCupo } from "@/domain/planes";
import type { Contexto } from "./contexto";
import { ramaHubDe } from "./lectura";
import { contarMiembros, planConBloqueo } from "./planes";
import { hashToken } from "./tokens";

const DIA = 24 * 60 * 60 * 1000;

export async function crearInvitacion(ctx: Contexto) {
  if (!ctx.esOwner) throw new HubError("NOT_ALLOWED", "Solo el owner del proyecto puede invitar");
  const token = randomBytes(24).toString("base64url");
  const vence = new Date(Date.now() + DIAS_INVITACION * DIA);
  await getDb().transaction(async (tx) => {
    exigirCupo(await planConBloqueo(ctx.proyectoId, tx), "miembros", await contarMiembros(ctx.proyectoId, tx));
    await tx
      .update(invitaciones)
      .set({ revocada: new Date() })
      .where(and(eq(invitaciones.proyectoId, ctx.proyectoId), isNull(invitaciones.revocada)));
    await tx
      .insert(invitaciones)
      .values({ proyectoId: ctx.proyectoId, creadaPor: ctx.miembroId, hash: hashToken(token), vence });
  });
  return { token, vence };
}

/** Invitación vigente del link, o null si no existe, venció o fue reemplazada. */
export async function invitacionVigente(token: string, ahora = new Date()) {
  const [fila] = await getDb()
    .select({ i: invitaciones, p: proyectos, invita: { handle: miembros.handle, nombre: miembros.nombre } })
    .from(invitaciones)
    .innerJoin(proyectos, eq(proyectos.id, invitaciones.proyectoId))
    .innerJoin(miembros, eq(miembros.id, invitaciones.creadaPor))
    .where(and(eq(invitaciones.hash, hashToken(token)), isNull(invitaciones.revocada)));
  return fila && fila.i.vence > ahora ? fila : null;
}

type Invitacion = NonNullable<Awaited<ReturnType<typeof invitacionVigente>>>;

/** ¿Esta cuenta puede leer el repo en GitHub? */
export async function tieneAccesoAlRepo(p: Invitacion["p"], handle: string): Promise<boolean> {
  const hub = ramaHubDe(p);
  try {
    const { data } = await hub.octokit.repos.getCollaboratorPermissionLevel({ ...hub.repo, username: handle });
    return data.permission !== "none";
  } catch (e) {
    if ((e as { status?: number }).status === 404) return false;
    throw e;
  }
}

export async function esMiembro(proyectoId: number, miembroId: number) {
  const filas = await getDb()
    .select({ rol: membresias.rol })
    .from(membresias)
    .where(and(eq(membresias.proyectoId, proyectoId), eq(membresias.miembroId, miembroId)));
  return filas.length > 0;
}

export async function aceptarInvitacion(token: string, miembro: { id: number; handle: string }) {
  const inv = await invitacionVigente(token);
  if (!inv) throw new HubError("NOT_FOUND", "La invitación venció o ya no es válida. Pide un link nuevo.");
  const destino = { owner: inv.p.repoOwner, repo: inv.p.repoNombre };
  if (await esMiembro(inv.p.id, miembro.id)) return destino;
  if (!(await tieneAccesoAlRepo(inv.p, miembro.handle))) {
    throw new HubError(
      "NOT_ALLOWED",
      `@${miembro.handle} no tiene acceso a ${destino.owner}/${destino.repo} en GitHub`,
    );
  }
  await getDb().transaction(async (tx) => {
    exigirCupo(await planConBloqueo(inv.p.id, tx), "miembros", await contarMiembros(inv.p.id, tx));
    const nuevas = await tx
      .insert(membresias)
      .values({ proyectoId: inv.p.id, miembroId: miembro.id, rol: "miembro" })
      .onConflictDoNothing()
      .returning({ id: membresias.miembroId });
    if (nuevas.length === 0) return;
    await tx.insert(actividad).values({
      proyectoId: inv.p.id,
      accion: "join",
      descripcion: "se unió al proyecto",
      actor: miembro.handle,
      via: "ui",
    });
  });
  return destino;
}
