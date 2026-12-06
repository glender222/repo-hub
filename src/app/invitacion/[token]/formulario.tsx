"use client";

import { useActionState } from "react";
import { BOTON_PRIMARIO, MensajeError } from "@/components/ui";
import { unirme } from "./acciones";

export function FormularioUnirme({ token, puede }: { token: string; puede: boolean }) {
  const [estado, accion, enviando] = useActionState(() => unirme(token), { error: null });
  return (
    <form action={accion} className="flex flex-col gap-sm">
      <MensajeError error={estado.error} />
      <button type="submit" disabled={!puede || enviando} className={`${BOTON_PRIMARIO} w-full`}>
        {enviando ? "Uniéndote…" : "Unirme al proyecto"}
      </button>
    </form>
  );
}
