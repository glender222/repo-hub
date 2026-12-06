/**
 * HU-02: crear un proyecto conectando un repo de GitHub.
 * Solo el owner da el token con scope repo; queda cifrado en `proyectos`.
 */
import "server-only";
import { and, eq } from "drizzle-orm";
import { descifrar } from "@/adapters/crypto";
import { getDb } from "@/adapters/db/client";
import { membresias, miembros, proyectos } from "@/adapters/db/schema";
import { asegurarAgentsMd, asegurarRamaHub, infoRepo } from "@/adapters/github/bootstrap";
import { octokitCon } from "@/adapters/github/cliente";
import { RamaHub } from "@/adapters/github/rama-hub";
import { HubError } from "@/domain/errores";
import { exigirCupo } from "@/domain/planes";
import { Clave, Config } from "@/domain/schemas";
import { getEnv } from "@/env";
import { proyectosGratisDe } from "./planes";
import { sincronizar } from "./sincronizacion";

export const URL_MCP = "https://repo-hub.glendervargas.me/api/mcp";
const REPO = /^([A-Za-z0-9-]{1,39})\/([A-Za-z0-9._-]{1,100})$/;

export type RepoDisponible = { completo: string; privado: boolean; actualizado: string | null };

const octokitDe = (tokenCifrado: string) => octokitCon(descifrar(tokenCifrado, getEnv().ENCRYPTION_KEY));

/** Repos donde el owner puede escribir, del más reciente al más viejo. */
export async function reposDisponibles(tokenCifrado: string): Promise<RepoDisponible[]> {
  const { data } = await octokitDe(tokenCifrado).repos.listForAuthenticatedUser({
    sort: "pushed",
    per_page: 100,
    affiliation: "owner,collaborator,organization_member",
  });
  return data
    .filter((r) => r.permissions?.push || r.permissions?.admin)
    .filter((r) => !r.archived)
    .map((r) => ({ completo: r.full_name, privado: r.private, actualizado: r.pushed_at ?? null }));
}

export async function crearProyecto(p: {
  miembro: { id: number; handle: string };
  repo: string;
  clave: string;
  plan: "gratis" | "team";
  tokenCifrado: string;
}): Promise<{ owner: string; repo: string; reutilizado: boolean }> {
  const m = REPO.exec(p.repo.trim());
  if (!m) throw new HubError("VALIDATION", "El repo tiene que tener la forma dueño/nombre");
  const clave = Clave.safeParse(p.clave.trim().toUpperCase());
  if (!clave.success) {
    throw new HubError("VALIDATION", "La clave va en mayúsculas, empieza con letra y tiene de 2 a 10 caracteres");
  }
  const repo = { owner: m[1]!, repo: m[2]! };
  const db = getDb();

  const [existente] = await db
    .select({ id: proyectos.id, repoOwner: proyectos.repoOwner, repoNombre: proyectos.repoNombre })
    .from(proyectos)
    .where(and(eq(proyectos.repoOwner, repo.owner), eq(proyectos.repoNombre, repo.repo)));
  if (existente) {
    const [miembro] = await db
      .select()
      .from(membresias)
      .where(and(eq(membresias.proyectoId, existente.id), eq(membresias.miembroId, p.miembro.id)));
    if (!miembro) {
      throw new HubError("ALREADY_LINKED", `${p.repo} ya está conectado a Repo Hub. Pídele una invitación a su owner.`);
    }
    return { owner: existente.repoOwner, repo: existente.repoNombre, reutilizado: true };
  }

  // Antes de tocar el repo (y otra vez al insertar, con la fila del owner bloqueada).
  exigirCupo(p.plan, "proyectos", await proyectosGratisDe(p.miembro.id));

  const octokit = octokitDe(p.tokenCifrado);
  const info = await infoRepo(octokit, repo);
  if (!info.puedeEscribir) throw new HubError("NOT_ALLOWED", `No tienes permiso de escritura en ${p.repo}`);

  const actor = { miembro: p.miembro.handle, via: "ui" as const };
  const { config } = await asegurarRamaHub(octokit, repo, Config.parse({ clave: clave.data }), actor);
  await asegurarAgentsMd(octokit, repo, info.ramaPrincipal, { clave: config.clave, urlMcp: URL_MCP, actor });

  // Nombres canónicos de GitHub (respetan mayúsculas del dueño).
  const { data } = await octokit.repos.get(repo);
  const proyectoId = await db.transaction(async (tx) => {
    await tx.select({ id: miembros.id }).from(miembros).where(eq(miembros.id, p.miembro.id)).for("update");
    exigirCupo(p.plan, "proyectos", await proyectosGratisDe(p.miembro.id, tx));
    const [nuevo] = await tx
      .insert(proyectos)
      .values({
        repoOwner: data.owner.login,
        repoNombre: data.name,
        clave: config.clave,
        plan: p.plan,
        ownerId: p.miembro.id,
        tokenOwnerCifrado: p.tokenCifrado,
      })
      .returning({ id: proyectos.id });
    await tx.insert(membresias).values({ proyectoId: nuevo!.id, miembroId: p.miembro.id, rol: "owner" });
    return nuevo!.id;
  });
  // Primera sincronización: el tablero arranca con las ramas que ya existen.
  await sincronizar({
    proyectoId,
    miembroId: p.miembro.id,
    clave: config.clave,
    hub: new RamaHub(octokit, { owner: data.owner.login, repo: data.name }),
    actor,
    esOwner: true,
  });
  return { owner: data.owner.login, repo: data.name, reutilizado: false };
}
