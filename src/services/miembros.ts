import "server-only";
import { asc, desc, eq } from "drizzle-orm";
import { getDb } from "@/adapters/db/client";
import { membresias, miembros, proyectos } from "@/adapters/db/schema";

export type DatosGithub = { githubId: number; handle: string; nombre: string | null; avatarUrl: string | null };

/** Crea o actualiza al miembro al entrar con GitHub. El handle puede cambiar; el id de GitHub no. */
export async function registrarIngreso(datos: DatosGithub) {
  const [m] = await getDb()
    .insert(miembros)
    .values(datos)
    .onConflictDoUpdate({
      target: miembros.githubId,
      set: { handle: datos.handle, nombre: datos.nombre, avatarUrl: datos.avatarUrl, ultimoIngreso: new Date() },
    })
    .returning({ id: miembros.id, handle: miembros.handle });
  return m!;
}

/** Proyecto al que entró por última vez (para la regla de entrada de HU-01), o null si no tiene. */
export async function ultimoProyecto(miembroId: number) {
  const [fila] = await getDb()
    .select({ id: proyectos.id, repoOwner: proyectos.repoOwner, repoNombre: proyectos.repoNombre })
    .from(membresias)
    .innerJoin(proyectos, eq(membresias.proyectoId, proyectos.id))
    .where(eq(membresias.miembroId, miembroId))
    .orderBy(desc(membresias.ultimoAcceso))
    .limit(1);
  return fila ?? null;
}

/** Proyectos de los que es parte, por nombre (selector de la barra lateral). */
export async function proyectosDe(miembroId: number): Promise<{ owner: string; repo: string }[]> {
  return getDb()
    .select({ owner: proyectos.repoOwner, repo: proyectos.repoNombre })
    .from(membresias)
    .innerJoin(proyectos, eq(membresias.proyectoId, proyectos.id))
    .where(eq(membresias.miembroId, miembroId))
    .orderBy(asc(proyectos.repoOwner), asc(proyectos.repoNombre));
}
