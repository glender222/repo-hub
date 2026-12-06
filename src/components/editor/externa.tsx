"use client";

/** HU-20 · Alerta roja: un commit en la rama hub que no hizo hub-bot. */
import { resolverExterna } from "@/app/p/acciones";
import { enlacesGithub } from "@/domain/enlaces";
import type { ExternaVista } from "@/services/lectura";
import { Icono } from "../icono";
import { BOTON_SECUNDARIO, LinkGithub } from "../ui";
import { useAccion } from "./accion";
import type { Editor } from "./tipos";

export function AvisoExterna({ externa: e, editor }: { externa: ExternaVista; editor: Editor }) {
  const { pendiente, error, correr } = useAccion();
  const resolver = (accion: "aceptar" | "revertir") =>
    correr(() => resolverExterna(editor.owner, editor.repo, e.sha, accion));
  return (
    <div
      role="region"
      aria-label="Alerta de edición externa"
      className="flex w-full flex-wrap items-center justify-between gap-md rounded-md border border-l-4 border-border border-l-danger bg-surface p-md"
    >
      <div className="flex min-w-0 flex-1 items-start gap-sm">
        <Icono nombre="gpp_maybe" className="shrink-0 text-[20px] text-danger" />
        <div className="flex min-w-0 flex-col gap-xs">
          <p className="text-body-md text-text">
            {e.autor} editó la rama <span className="font-mono text-mono-sm">hub</span> fuera de Repo Hub: «{e.mensaje}»{" "}
            <LinkGithub
              href={enlacesGithub({ owner: editor.owner, nombre: editor.repo }).commit(e.sha)}
              className="font-mono text-mono-sm"
            >
              {e.sha.slice(0, 7)}
            </LinkGithub>
          </p>
          <p className="text-label-sm break-words text-text-muted">
            <span className="font-mono text-mono-sm">{e.archivos.join(", ")}</span>
            {!e.cumple && " · no cumple el formato, así que solo se puede revertir"}
            {!editor.esOwner && " · lo resuelve el owner del proyecto"}
          </p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-sm">
        {error && (
          <span role="alert" className="max-w-[20rem] text-label-sm text-danger">
            {error}
          </span>
        )}
        {editor.esOwner && (
          <>
            {e.cumple && (
              <button
                type="button"
                disabled={pendiente}
                onClick={() => resolver("aceptar")}
                className={BOTON_SECUNDARIO}
              >
                Aceptar
              </button>
            )}
            <button
              type="button"
              disabled={pendiente}
              onClick={() => resolver("revertir")}
              className={`${BOTON_SECUNDARIO} text-danger!`}
            >
              Revertir
            </button>
          </>
        )}
      </div>
    </div>
  );
}
