/**
 * HU-13 · Tokens de agente. El token (rh_ + 32 bytes aleatorios) se muestra una
 * sola vez; en la base queda su sha256 y un prefijo para reconocerlo. Un token
 * pertenece a un miembro dentro de un proyecto y actúa con sus permisos.
 */
import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, desc, eq, isNull } from "drizzle-orm";
import { getDb } from "@/adapters/db/client";
import { membresias, miembros, proyectos, tokensAgente } from "@/adapters/db/schema";
import { HubError } from "@/domain/errores";
import type { Contexto } from "./contexto";
import { ramaHubDe } from "./lectura";

export const PRODUCTOS_AGENTE = ["Claude Code", "Cursor", "Codex", "Otro"] as const;
const PREFIJO = "rh_";

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function crearTokenAgente(ctx: Contexto, input: { producto: string }) {
  const producto = input.producto.trim();
  if (!producto || producto.length > 40) throw new HubError("VALIDATION", "Elige el agente que vas a conectar");
  const token = PREFIJO + randomBytes(32).toString("base64url");
  const [fila] = await getDb()
    .insert(tokensAgente)
    .values({
      proyectoId: ctx.proyectoId,
      miembroId: ctx.miembroId,
      producto,
      hash: hashToken(token),
      prefijo: token.slice(0, PREFIJO.length + 6),
    })
    .returning({ id: tokensAgente.id });
  return { id: fila!.id, token };
}

export async function misTokens(ctx: Pick<Contexto, "proyectoId" | "miembroId">) {
  return getDb()
    .select({
      id: tokensAgente.id,
      producto: tokensAgente.producto,
      prefijo: tokensAgente.prefijo,
      creado: tokensAgente.creado,
      ultimoUso: tokensAgente.ultimoUso,
    })
    .from(tokensAgente)
    .where(
      and(
        eq(tokensAgente.proyectoId, ctx.proyectoId),
        eq(tokensAgente.miembroId, ctx.miembroId),
        isNull(tokensAgente.revocado),
      ),
    )
    .orderBy(desc(tokensAgente.creado));
}

/** Revoca un token propio. Uno ajeno o inexistente da NOT_FOUND (no se revela si existe). */
export async function revocarToken(ctx: Pick<Contexto, "proyectoId" | "miembroId">, id: number) {
  const r = await getDb()
    .update(tokensAgente)
    .set({ revocado: new Date() })
    .where(
      and(
        eq(tokensAgente.id, id),
        eq(tokensAgente.proyectoId, ctx.proyectoId),
        eq(tokensAgente.miembroId, ctx.miembroId),
        isNull(tokensAgente.revocado),
      ),
    )
    .returning({ id: tokensAgente.id });
  if (r.length === 0) throw new HubError("NOT_FOUND", "Ese token no existe o ya fue revocado");
}

/**
 * Contexto del MCP a partir del header Authorization. Token desconocido,
 * revocado o de alguien que ya no es miembro → UNAUTHORIZED.
 */
export async function contextoDeToken(token: string | null): Promise<Contexto & { producto: string }> {
  if (!token?.startsWith(PREFIJO))
    throw new HubError("UNAUTHORIZED", "Falta el token del agente (Authorization: Bearer rh_…)");
  const db = getDb();
  const [fila] = await db
    .select({ t: tokensAgente, p: proyectos, handle: miembros.handle, rol: membresias.rol })
    .from(tokensAgente)
    .innerJoin(proyectos, eq(proyectos.id, tokensAgente.proyectoId))
    .innerJoin(miembros, eq(miembros.id, tokensAgente.miembroId))
    .innerJoin(
      membresias,
      and(eq(membresias.proyectoId, tokensAgente.proyectoId), eq(membresias.miembroId, tokensAgente.miembroId)),
    )
    .where(and(eq(tokensAgente.hash, hashToken(token)), isNull(tokensAgente.revocado)));
  if (!fila) throw new HubError("UNAUTHORIZED", "Token inválido o revocado");
  await db.update(tokensAgente).set({ ultimoUso: new Date() }).where(eq(tokensAgente.id, fila.t.id));
  return {
    proyectoId: fila.p.id,
    miembroId: fila.t.miembroId,
    clave: fila.p.clave,
    hub: ramaHubDe(fila.p),
    actor: { miembro: fila.handle, via: "mcp" },
    esOwner: fila.rol === "owner",
    producto: fila.t.producto,
  };
}
