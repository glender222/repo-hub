"use client";

import { regenerarOnboarding } from "@/app/p/acciones";
import { Icono } from "../icono";
import { BOTON_PRIMARIO, BOTON_SECUNDARIO } from "../ui";
import { useAccion } from "./accion";
import type { Editor } from "./tipos";

export function BotonOnboarding({ editor, primera, lleno }: { editor?: Editor; primera: boolean; lleno: boolean }) {
  const { pendiente, error, correr } = useAccion();
  return (
    <div className="flex flex-wrap items-center gap-sm">
      {error && (
        <span role="alert" className="max-w-[28rem] text-label-sm text-danger">
          {error}
        </span>
      )}
      <button
        type="button"
        disabled={!editor || lleno || pendiente}
        title={editor ? undefined : "Demo de solo lectura"}
        onClick={() => editor && correr(() => regenerarOnboarding(editor.owner, editor.repo))}
        className={primera ? BOTON_PRIMARIO : BOTON_SECUNDARIO}
      >
        <Icono
          nombre={pendiente ? "progress_activity" : primera ? "auto_awesome" : "refresh"}
          className={`text-[16px] ${pendiente ? "animate-spin" : ""}`}
        />
        {pendiente ? "Generando…" : primera ? "Generar resumen" : "Regenerar"}
      </button>
    </div>
  );
}
