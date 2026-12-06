import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "@/auth";
import { cargarProyecto } from "@/services/lectura";

/** Sesión + proyecto (una sola lectura por request). Sin sesión → login; sin acceso → 404. */
export const proyectoDeLaRuta = cache(async (owner: string, repo: string) => {
  const sesion = await auth();
  if (!sesion?.user?.miembroId) redirect("/");
  const cargado = await cargarProyecto(owner, repo, sesion.user.miembroId);
  if (!cargado) notFound();
  return { ...cargado, sesion, base: `/p/${cargado.proyecto.datos.repo.owner}/${cargado.proyecto.datos.repo.nombre}` };
});
