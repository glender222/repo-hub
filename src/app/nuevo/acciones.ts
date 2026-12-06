"use server";

import { redirect } from "next/navigation";
import { explicar } from "@/adapters/errores";
import { auth, SCOPE_OWNER, signIn, tokenRepoCifrado } from "@/auth";
import type { Conexion, Revision } from "@/domain/conexion";
import { esHubError } from "@/domain/errores";
import type { Plan } from "@/domain/planes";
import {
  crearProyecto,
  crearRepoYProyecto,
  reposDisponibles,
  revisarRepo,
  type ProyectoCreado,
} from "@/services/proyectos";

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

/** Los repos donde puede escribir, o null si falta el permiso o GitHub no responde. */
export async function misRepos() {
  const { tokenCifrado } = await duenoDelToken();
  return tokenCifrado ? reposDisponibles(tokenCifrado).catch(() => null) : null;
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

/** `repo` es el repo del que habla el error, si ya existe en GitHub. */
export type EstadoConexion = { conexion: Conexion | null; error: string | null; repo: string | null };

type Datos = { miembro: { id: number; handle: string }; clave: string; plan: Plan; tokenCifrado: string };

/** Lo común a los dos flujos: quién es, la clave y el plan, y qué se muestra si falla. */
async function intentar(
  form: FormData,
  repo: string | null,
  correr: (datos: Datos) => Promise<ProyectoCreado>,
): Promise<EstadoConexion> {
  const { miembro, tokenCifrado } = await duenoDelToken();
  if (!tokenCifrado) return { conexion: null, error: SIN_ACCESO, repo };
  let r;
  try {
    const plan = form.get("plan") === "team" ? "team" : "gratis";
    r = await correr({ miembro, clave: String(form.get("clave") ?? ""), plan, tokenCifrado });
  } catch (e) {
    const detalle = esHubError(e) ? (e.detalle as { repo?: string } | undefined) : undefined;
    return { conexion: null, error: explicar(e), repo: detalle?.repo ?? repo };
  }
  // Ya era parte del proyecto (por ejemplo, si se perdió la respuesta del primer intento).
  if (!r.conexion) redirect(`/p/${r.owner}/${r.nombre}`);
  return { conexion: r.conexion, error: null, repo: null };
}

/** HU-24: conecta un repo que ya existe. */
export async function conectar(_previo: EstadoConexion, form: FormData) {
  const repo = String(form.get("repo") ?? "");
  const ramaBase = String(form.get("rama_base") ?? "");
  return intentar(form, repo, (datos) => crearProyecto({ ...datos, repo, ramaBase }));
}

/** HU-25: crea el repo, privado salvo que se elija público, y lo conecta. */
export async function crear(_previo: EstadoConexion, form: FormData) {
  const nombre = String(form.get("nombre") ?? "");
  const privado = form.get("visibilidad") !== "publico";
  return intentar(form, null, (datos) => crearRepoYProyecto({ ...datos, nombre, privado }));
}
