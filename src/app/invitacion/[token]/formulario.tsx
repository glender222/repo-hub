"use client";

import { useActionState } from "react";
import { BOTON_PRIMARIO } from "@/components/ui";
import { unirme } from "./acciones";

export function FormularioUnirme({ token, puede }: { token: string; puede: boolean }) {
  const [estado, accion, enviando] = useActionState(() => unirme(token), { error: null });
  return (
    <form action={accion} className="flex flex-col gap-sm">
      {estado.error && (
        <p role="alert" className="text-label-sm text-danger">
          {estado.error}
        </p>
      )}
      <button type="submit" disabled={!puede || enviando} className={`${BOTON_PRIMARIO} w-full`}>
        {enviando ? "Uniéndote…" : "Unirme al proyecto"}
      </button>
    </form>
  );
}
