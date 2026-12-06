/** Piezas visuales compartidas (sistema de diseño de Stitch). */
import type { ReactNode } from "react";
import type { EstadoItem, TipoItem } from "@/domain/schemas";
import type { Miembro } from "@/domain/vista";
import { Icono } from "./icono";

export const ICONO_TIPO: Record<TipoItem, string> = {
  feature: "extension",
  bug: "bug_report",
  refactor: "code",
  chore: "build",
};

export const ESTADO_ITEM: Record<EstadoItem, { texto: string; icono: string; color: string; badge: string }> = {
  propuesta: {
    texto: "Propuesta",
    icono: "radio_button_unchecked",
    color: "text-text-muted",
    badge: "bg-surface-raised text-text-muted border border-border",
  },
  en_curso: { texto: "En curso", icono: "sync", color: "text-info", badge: "bg-info text-background" },
  en_review: { texto: "En review", icono: "rate_review", color: "text-primary", badge: "bg-primary text-on-primary" },
  hecha: { texto: "Hecha", icono: "check_circle", color: "text-success", badge: "bg-success text-background" },
  cancelada: {
    texto: "Cancelada",
    icono: "block",
    color: "text-text-muted",
    badge: "bg-surface-raised text-text-muted border border-border",
  },
};

export function ChipTipo({ tipo }: { tipo: TipoItem }) {
  return (
    <span className="inline-flex items-center gap-xs rounded-full border border-border bg-surface-raised px-sm py-xs text-label-sm text-text-muted">
      <Icono nombre={ICONO_TIPO[tipo]} className="text-[14px]" />
      {tipo}
    </span>
  );
}

export function BadgeEstado({ estado }: { estado: EstadoItem }) {
  const e = ESTADO_ITEM[estado];
  return (
    <span role="status" className={`inline-flex items-center gap-xs rounded-full px-sm py-xs text-label-sm ${e.badge}`}>
      <Icono nombre={e.icono} className="text-[14px]" />
      {e.texto}
    </span>
  );
}

/** Violeta: solo para acciones hechas por agentes vía MCP. */
export function BadgeAgente({ texto = "agente", chico = false }: { texto?: string; chico?: boolean }) {
  return (
    <span
      role="status"
      className="inline-flex shrink-0 items-center gap-xs rounded-full bg-agent px-sm py-xs text-label-sm text-on-agent"
    >
      <Icono nombre="smart_toy" className={chico ? "text-[12px]" : "text-[14px]"} />
      {texto}
    </span>
  );
}

export function Avatar({ miembro, fondo = "bg-surface-raised" }: { miembro: Miembro; fondo?: string }) {
  return (
    <span
      title={miembro.nombre}
      className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-border ${fondo} text-label-sm text-text`}
    >
      {miembro.iniciales}
    </span>
  );
}

export function Mono({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <span className={`font-mono text-mono-sm ${className}`}>{children}</span>;
}

export function Seccion({
  id,
  titulo,
  extra,
  children,
}: {
  id: string;
  titulo: string;
  extra?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-md rounded-lg border border-border bg-surface p-md">
      <div className="flex items-center justify-between border-b border-border pb-sm">
        <h2 id={id} className="font-headline text-headline-md text-text">
          {titulo}
        </h2>
        {extra}
      </div>
      {children}
    </section>
  );
}

export const BOTON_SECUNDARIO =
  "inline-flex items-center justify-center gap-sm rounded-md border border-border bg-surface-raised px-md py-sm text-label-sm text-text transition-colors hover:bg-surface focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60";

/** Salidas discretas ("Cancelar", "Cerrar") al lado de otro botón. */
export const BOTON_DISCRETO =
  "inline-flex items-center justify-center rounded-md px-sm py-sm text-label-sm text-text-muted transition-colors hover:text-text focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none";

/** Una sola por pantalla (DESIGN.md). Un diálogo cuenta como otra pantalla. */
export const BOTON_PRIMARIO =
  "inline-flex items-center justify-center gap-sm rounded-md bg-primary px-md py-sm text-label-sm text-on-primary transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60";
