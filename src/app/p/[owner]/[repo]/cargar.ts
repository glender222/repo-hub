import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "@/auth";
import type { Editor } from "@/components/editor/tipos";
import { cargarProyecto } from "@/services/lectura";

/** Sesión + proyecto (una sola lectura por request). Sin sesión → login; sin acceso → 404. */
export const proyectoDeLaRuta = cache(async (owner: string, repo: string) => {
  const sesion = await auth();
  if (!sesion?.user?.miembroId) redirect("/");
  const cargado = await cargarProyecto(owner, repo, sesion.user.miembroId);
  if (!cargado) notFound();
  const { datos } = cargado.proyecto;
  const editor: Editor = {
    owner: datos.repo.owner,
    repo: datos.repo.nombre,
    clave: datos.config.clave,
    yo: sesion.user.handle,
    esOwner: cargado.rol === "owner",
    equipo: datos.miembros.map(({ handle, nombre, iniciales }) => ({ handle, nombre, iniciales })),
  };
  // Informativo (el modal lo muestra); el ID real se reserva al crear.
  const max = Math.max(0, ...datos.items.map((i) => Number(i.id.split("-")[1])));
  const siguienteId = `${datos.config.clave}-${max + 1}`;
  return { ...cargado, sesion, editor, siguienteId, base: `/p/${datos.repo.owner}/${datos.repo.nombre}` };
});
