"use server";

import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { esHubError } from "@/domain/errores";
import { aceptarInvitacion } from "@/services/invitaciones";

export async function unirme(token: string): Promise<{ error: string | null }> {
  const sesion = await auth();
  if (!sesion?.user?.miembroId) redirect(`/invitacion/${encodeURIComponent(token)}`);
  let destino: string;
  try {
    const r = await aceptarInvitacion(token, { id: sesion.user.miembroId, handle: sesion.user.handle });
    destino = `/p/${r.owner}/${r.repo}/onboarding`;
  } catch (e) {
    if (esHubError(e)) return { error: e.message };
    console.error("aceptar invitación", e);
    return { error: "GitHub no respondió como esperábamos. Prueba de nuevo en un momento." };
  }
  redirect(destino);
}
