"use server";

import { redirect } from "next/navigation";
import { auth, SCOPE_OWNER, signIn, tokenRepoCifrado } from "@/auth";
import { esHubError } from "@/domain/errores";
import { crearProyecto } from "@/services/proyectos";

export type EstadoForm = { error: string | null };

/** Segundo signIn, solo para el owner: pide el scope repo para conectar un repositorio. */
export async function pedirAccesoARepos() {
  await signIn("github", { redirectTo: "/nuevo" }, { scope: SCOPE_OWNER });
}

export async function crear(_prev: EstadoForm, form: FormData): Promise<EstadoForm> {
  const sesion = await auth();
  if (!sesion?.user?.miembroId) redirect("/");
  const tokenCifrado = await tokenRepoCifrado();
  if (!tokenCifrado) return { error: "Falta autorizar el acceso a tus repositorios." };

  let destino: string;
  try {
    const r = await crearProyecto({
      miembro: { id: sesion.user.miembroId, handle: sesion.user.handle },
      repo: String(form.get("repo") ?? ""),
      clave: String(form.get("clave") ?? ""),
      plan: form.get("plan") === "team" ? "team" : "gratis",
      tokenCifrado,
    });
    destino = `/p/${r.owner}/${r.repo}`;
  } catch (e) {
    if (esHubError(e)) return { error: e.message };
    console.error("crear proyecto", e);
    return { error: "GitHub no respondió como esperábamos. Prueba de nuevo en un momento." };
  }
  redirect(destino);
}
