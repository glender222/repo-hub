"use client";

import { useState, type ReactNode } from "react";
import { Icono } from "./icono";

/**
 * Banner ámbar de cruce. "Descartar" lo oculta en esta vista; el descarte
 * persistente (por tipo, rama e ítem) llega con las alertas del Sprint 2.
 */
export function AvisoCruce({ children, acciones }: { children: ReactNode; acciones?: ReactNode }) {
  const [visible, setVisible] = useState(true);
  if (!visible) return null;
  return (
    <div
      role="region"
      aria-label="Alerta de cruce entre ramas"
      className="flex w-full flex-wrap items-center justify-between gap-md rounded-md border border-l-4 border-border border-l-warning bg-surface p-md"
    >
      <div className="flex min-w-0 items-center gap-sm">
        <Icono nombre="warning" className="shrink-0 text-[20px] text-warning" />
        <p className="text-body-md text-text">{children}</p>
      </div>
      <div className="flex shrink-0 items-center gap-sm">
        {acciones}
        <button
          type="button"
          onClick={() => setVisible(false)}
          className="inline-flex items-center justify-center rounded-md border border-border bg-surface-raised px-md py-sm text-label-sm text-text-muted transition-colors hover:bg-background hover:text-text focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
        >
          Descartar
        </button>
      </div>
    </div>
  );
}

export function BotonCopiar({ texto, etiqueta }: { texto: string; etiqueta: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <button
      type="button"
      aria-label={etiqueta}
      onClick={() => {
        void navigator.clipboard?.writeText(texto);
        setCopiado(true);
        setTimeout(() => setCopiado(false), 1200);
      }}
      className="inline-flex items-center justify-center rounded-sm p-xs text-text-muted hover:text-text focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
    >
      <Icono nombre={copiado ? "check" : "content_copy"} className="text-[16px]" />
    </button>
  );
}
