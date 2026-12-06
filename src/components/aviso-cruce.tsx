"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { descartarAlerta } from "@/app/p/acciones";
import { Icono } from "./icono";

/**
 * Banner ámbar de cruce. Con `descartar`, el descarte se guarda (por rama e
 * ítem afectado) y no vuelve a aparecer; sin él (la demo) solo se oculta en esta vista.
 */
export function AvisoCruce({
  children,
  acciones,
  descartar,
}: {
  children: ReactNode;
  acciones?: ReactNode;
  descartar?: { owner: string; repo: string; rama: string; items: string[] };
}) {
  const [visible, setVisible] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();
  const router = useRouter();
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
        {error && (
          <span role="alert" className="text-label-sm text-danger">
            {error}
          </span>
        )}
        {acciones}
        <button
          type="button"
          disabled={pendiente}
          onClick={() => {
            if (!descartar) return setVisible(false);
            setError(null);
            iniciar(async () => {
              const r = await descartarAlerta(descartar.owner, descartar.repo, descartar.rama, descartar.items);
              if (r.error) setError(r.error);
              else {
                setVisible(false);
                router.refresh();
              }
            });
          }}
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
