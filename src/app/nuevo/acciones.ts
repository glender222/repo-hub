"use server";

import { redirect } from "next/navigation";
import { explicar } from "@/adapters/errores";
import { auth, SCOPE_OWNER, signIn, tokenRepoCifrado } from "@/auth";
import type { Conexion, Revision } from "@/domain/conexion";
import { crearProyecto, revisarRepo } from "@/services/proyectos";

const SIN_ACCESO = "Falta autorizar el acceso a tus repositorios. Recarga la página.";

/** Segundo signIn, solo para el owner: pide el scope repo para conectar un repositorio. */
export async function pedirAccesoARepos() {
  await signIn("github", { redirectTo: "/nuevo" }, { scope: SCOPE_OWNER });
}

async function duenoDelToken() {
  const sesion = await auth();
  if (!sesion?.user?.miembroId) redirect("/");
  const { miembroId: id, handle } = sesion.user;
  return { miembro: { id, handle }, tokenCifrado: await tokenRepoCifrado() };
}

export type ResultadoRevision = { revision: Revision | null; error: string | null };

/** HU-24: al elegir un repo, cómo está y qué va a pasar si se conecta. Solo lee. */
export async function revisar(repo: string): Promise<ResultadoRevision> {
  const { miembro, tokenCifrado } = await duenoDelToken();
  if (!tokenCifrado) return { revision: null, error: SIN_ACCESO };
  try {
    return { revision: await revisarRepo({ miembroId: miembro.id, repo: String(repo), tokenCifrado }), error: null };
  } catch (e) {
    return { revision: null, error: explicar(e) };
  }
}

/** Resultado de conectar `repo`: el error es de ese repo, aunque después se elija otro. */
export type EstadoConexion = { repo: string; conexion: Conexion | null; error: string | null };

export async function conectar(_previo: EstadoConexion, form: FormData): Promise<EstadoConexion> {
  const { miembro, tokenCifrado } = await duenoDelToken();
  const campo = (nombre: string) => String(form.get(nombre) ?? "");
  const repo = campo("repo");
  if (!tokenCifrado) return { repo, conexion: null, error: SIN_ACCESO };
  let r;
  try {
    r = await crearProyecto({
      miembro,
      repo,
      clave: campo("clave"),
      ramaBase: campo("rama_base"),
      plan: campo("plan") === "team" ? "team" : "gratis",
      tokenCifrado,
    });
  } catch (e) {
    return { repo, conexion: null, error: explicar(e) };
  }
  // Ya era parte del proyecto (por ejemplo, si se perdió la respuesta del primer intento).
  if (!r.conexion) redirect(`/p/${r.owner}/${r.nombre}`);
  return { repo, conexion: r.conexion, error: null };
}
