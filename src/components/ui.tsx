/** Piezas visuales compartidas (sistema de diseño de Stitch). */
import type { ReactNode } from "react";
import type { EstadoItem, TipoItem } from "@/domain/schemas";
import type { Miembro, Rama } from "@/domain/vista";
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

/** Texto en el que lo que viene del repo va entre `comillas invertidas`: se muestra en mono. */
export function TextoRepo({ children }: { children: string }) {
  return children.split("`").map((t, i) =>
    i % 2 ? (
      <span key={i} className="font-mono text-mono-sm wrap-anywhere text-text">
        {t}
      </span>
    ) : (
      t
    ),
  );
}

/** Error de un formulario entero, encima de sus botones. */
export function AlertaError({ children }: { children: string }) {
  return (
    <p role="alert" className="rounded-md border border-danger/40 bg-danger/10 px-md py-sm text-body-md text-danger">
      <TextoRepo>{children}</TextoRepo>
    </p>
  );
}

/** Error al lado de un control. */
export function MensajeError({ error, className = "" }: { error: string | null; className?: string }) {
  if (!error) return null;
  return (
    <span role="alert" className={`text-label-sm text-danger ${className}`}>
      <TextoRepo>{error}</TextoRepo>
    </span>
  );
}

export function Mono({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <span className={`font-mono text-mono-sm ${className}`}>{children}</span>;
}

/**
 * Link a GitHub (DESIGN.md): todo lo que viene del repo abre otra pestaña, lleva ↗
 * y su etiqueta accesible lo dice. Los links sin ↗ se quedan dentro de Repo Hub.
 */
export function LinkGithub({
  href,
  children,
  icono,
  titulo,
  className = "",
}: {
  href: string;
  children: ReactNode;
  /** Ícono de lo que abre, delante del texto ("fork_right", "merge"). */
  icono?: string;
  titulo?: string;
  className?: string;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      title={titulo}
      className={`group/github inline-flex max-w-full min-w-0 items-center gap-xs focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${className}`}
    >
      {icono && <Icono nombre={icono} className="shrink-0 text-[14px]" />}
      <span className="min-w-0 wrap-anywhere underline-offset-4 group-hover/github:underline">{children}</span>
      <Icono nombre="arrow_outward" className="shrink-0 text-[12px]" />
      <span className="sr-only"> (abre GitHub)</span>
    </a>
  );
}

const COLOR_PR = {
  abierto: "bg-info text-background",
  mergeado: "bg-success text-background",
  cerrado: "border border-border bg-surface text-text-muted",
};

export function ChipPr({ pr, href }: { pr: NonNullable<Rama["pr"]>; href: string }) {
  return (
    <LinkGithub
      href={href}
      icono="merge"
      titulo={pr.titulo}
      className={`shrink-0 rounded-full px-sm py-xs text-label-sm tabular-nums ${COLOR_PR[pr.estado]}`}
    >
      PR #{pr.numero} {pr.estado}
    </LinkGithub>
  );
}

export function ChipRama({ nombre, href }: { nombre: string; href: string }) {
  return (
    <LinkGithub
      href={href}
      icono="fork_right"
      className="rounded-sm border border-border bg-surface px-sm py-xs font-mono text-mono-sm text-text"
    >
      {nombre}
    </LinkGithub>
  );
}

/** Cruce abierto: ícono y texto, nunca solo el color. */
export function SenalCruce({ texto = "Cruce" }: { texto?: string }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-xs text-label-sm text-warning">
      <Icono nombre="warning" className="text-[14px]" />
      {texto}
    </span>
  );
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
  "inline-flex items-center justify-center gap-sm rounded-md border border-primary bg-primary px-md py-sm text-label-sm text-on-primary transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60";
