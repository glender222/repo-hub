"use client";

/** Piezas que comparten los dos flujos de "Nuevo proyecto". */
import { useId, type ReactNode } from "react";
import { Icono } from "@/components/icono";

/** Formulario que se envía al conectar. Los campos que están fuera de él lo nombran con `form`. */
export const FORMULARIO = "conectar";

export const CAMPO =
  "rounded-md border border-border bg-background px-sm py-sm font-mono text-mono-sm text-text focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none";

export function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section aria-label={titulo} className="flex flex-col gap-md rounded-lg border border-border bg-surface p-md">
      <h2 className="border-b border-border pb-sm font-headline text-headline-md">{titulo}</h2>
      {children}
    </section>
  );
}

/** Etiqueta y ayuda de un control, que recibe los atributos que lo unen a ellas. */
export function Campo({
  etiqueta,
  ayuda,
  children,
}: {
  etiqueta: string;
  ayuda?: ReactNode;
  children: (atributos: { id: string; "aria-describedby": string }) => ReactNode;
}) {
  const id = useId();
  return (
    <div className="flex min-w-[14rem] flex-1 flex-col items-start gap-xs">
      <label htmlFor={id} className="text-label-sm text-text-muted">
        {etiqueta}
      </label>
      {children({ id, "aria-describedby": `${id}-ayuda` })}
      <span id={`${id}-ayuda`} className="text-label-sm text-text-muted empty:hidden">
        {ayuda}
      </span>
    </div>
  );
}

export function Visibilidad({ privado }: { privado: boolean }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-xs rounded-full border border-border bg-surface-raised px-sm py-xs text-label-sm text-text-muted">
      <Icono nombre={privado ? "lock" : "public"} className="text-[12px]" />
      {privado ? "privado" : "público"}
    </span>
  );
}
