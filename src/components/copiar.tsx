"use client";

import { useState } from "react";
import { Icono } from "./icono";

export function BotonCopiar({
  texto,
  etiqueta,
  conTexto = false,
}: {
  texto: string;
  etiqueta: string;
  conTexto?: boolean;
}) {
  const [copiado, setCopiado] = useState(false);
  return (
    <button
      type="button"
      aria-label={etiqueta}
      onClick={async () => {
        await navigator.clipboard.writeText(texto);
        setCopiado(true);
        setTimeout(() => setCopiado(false), 1200);
      }}
      className="inline-flex shrink-0 items-center justify-center gap-xs rounded-sm p-xs text-label-sm text-text-muted hover:text-text focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
    >
      <Icono nombre={copiado ? "check" : "content_copy"} className="text-[16px]" />
      {conTexto && (copiado ? "Copiado" : "Copiar")}
    </button>
  );
}

/** Texto para copiar y pegar en otro lado (un comando, un bloque de AGENTS.md). */
export function Bloque({ texto, etiqueta }: { texto: string; etiqueta: string }) {
  return (
    <div className="flex items-start justify-between gap-md rounded-md border border-border bg-background p-sm">
      <pre className="min-w-0 font-mono text-mono-sm wrap-anywhere whitespace-pre-wrap text-text">{texto}</pre>
      <BotonCopiar texto={texto} etiqueta={etiqueta} conTexto />
    </div>
  );
}
