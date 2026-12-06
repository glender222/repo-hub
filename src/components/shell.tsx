import Link from "next/link";
import type { ReactNode } from "react";
import type { Proyecto } from "@/domain/vista";
import { Icono } from "./icono";

type Seccion = "tablero" | "equipo" | "sin-vincular" | "onboarding" | "ajustes";

const NAV: { id: Seccion; texto: string; icono: string; listo: boolean }[] = [
  { id: "tablero", texto: "Tablero", icono: "view_kanban", listo: true },
  { id: "equipo", texto: "Equipo", icono: "group", listo: true },
  { id: "sin-vincular", texto: "Sin vincular", icono: "link_off", listo: true },
  { id: "onboarding", texto: "Onboarding", icono: "terminal", listo: false },
  { id: "ajustes", texto: "Ajustes", icono: "settings", listo: false },
];

/** Barra lateral + contenido. `base` es la ruta del proyecto ("/demo" o "/p/owner/repo"). */
export function Shell({
  proyecto,
  base,
  activa,
  aviso,
  children,
}: {
  proyecto: Proyecto;
  base: string;
  activa: Seccion;
  aviso?: ReactNode;
  children: ReactNode;
}) {
  const { datos, sinVincular } = proyecto;
  const agentes = datos.miembros.filter((m) => m.agente).length;
  return (
    <div className="flex min-h-screen w-full bg-background text-text">
      <aside className="flex min-h-screen w-64 shrink-0 flex-col justify-between gap-lg border-r border-border bg-surface p-md">
        <div className="flex flex-col gap-lg">
          <div className="flex flex-col gap-md">
            <Link href={base} className="flex items-center gap-sm px-xs">
              <Icono nombre="hub" className="text-[20px] text-primary" />
              <span className="font-headline text-headline-md">Repo Hub</span>
            </Link>
            <div className="flex w-full items-center justify-between gap-sm rounded-md border border-border bg-surface-raised px-sm py-sm">
              <span className="flex min-w-0 items-center gap-sm">
                <Icono nombre="folder_open" className="shrink-0 text-[16px] text-text-muted" />
                <span className="truncate font-mono text-mono-sm">{datos.nombre}</span>
              </span>
              <Icono nombre="unfold_more" className="shrink-0 text-[16px] text-text-muted" />
            </div>
          </div>

          <nav aria-label="Navegación del proyecto" className="flex flex-col gap-xs">
            {NAV.map((n) => {
              const actual = n.id === activa;
              const contenido = (
                <>
                  <span className="flex items-center gap-sm">
                    <Icono nombre={n.icono} className={`text-[18px] ${actual ? "text-primary" : ""}`} />
                    <span className="text-label-sm">{n.texto}</span>
                  </span>
                  {n.id === "sin-vincular" && (
                    <span className="inline-flex items-center justify-center rounded-full border border-border bg-surface-raised px-sm py-xs text-label-sm text-text tabular-nums">
                      {sinVincular.length}
                    </span>
                  )}
                </>
              );
              const clase = `flex items-center justify-between gap-sm rounded-md px-sm py-sm ${
                actual
                  ? "border border-border bg-surface-raised text-text"
                  : "text-text-muted transition-colors hover:bg-surface-raised hover:text-text"
              }`;
              return n.listo ? (
                <Link
                  key={n.id}
                  href={n.id === "tablero" ? base : `${base}/${n.id}`}
                  aria-current={actual ? "page" : undefined}
                  className={clase}
                >
                  {contenido}
                </Link>
              ) : (
                <span key={n.id} title="Llega en el Sprint 3" aria-disabled className={`${clase} cursor-default`}>
                  {contenido}
                </span>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-col gap-sm border-t border-border pt-md">
          <div className="flex items-center justify-between px-xs">
            <span className="text-label-sm text-text-muted">Equipo remoto</span>
            <span className="font-mono text-mono-sm text-text-muted tabular-nums">{datos.miembros.length} devs</span>
          </div>
          {agentes > 0 && (
            <div className="flex items-center gap-xs px-xs">
              <span className="inline-flex items-center gap-xs rounded-full bg-agent px-sm py-xs text-label-sm text-on-agent">
                <Icono nombre="smart_toy" className="text-[14px]" />
                {agentes} {agentes === 1 ? "agente" : "agentes"} via MCP
              </span>
            </div>
          )}
        </div>
      </aside>

      <main className="flex min-w-0 flex-1 flex-col gap-lg p-lg">
        {aviso}
        {children}
      </main>
    </div>
  );
}
