"use client";

/**
 * Selector de proyecto (HU-24): mis proyectos, conectar otro repo y salir. Es un
 * popover del navegador, así que se cierra solo con Esc o con un clic fuera.
 */
import Link from "next/link";
import { salir } from "@/app/acciones";
import { Icono } from "./icono";

const OPCION =
  "flex w-full items-center gap-sm rounded-md px-sm py-sm text-left transition-colors hover:bg-surface focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none";

export function Selector({
  proyectos,
  actual,
}: {
  proyectos: { owner: string; repo: string }[];
  actual: { owner: string; nombre: string };
}) {
  return (
    <>
      <button
        type="button"
        popoverTarget="selector"
        aria-label={`${actual.nombre}: cambiar de proyecto, conectar otro repo o salir`}
        className="flex min-w-0 flex-1 items-center justify-between gap-xs rounded-md border border-border bg-surface-raised px-sm py-sm transition-colors hover:border-text-muted focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
      >
        <span className="truncate font-mono text-mono-sm">{actual.nombre}</span>
        <Icono nombre="unfold_more" className="shrink-0 text-[16px] text-text-muted" />
      </button>
      {/* La barra lateral es fija, así que el selector siempre está en el mismo lugar de la ventana. */}
      <div
        id="selector"
        popover="auto"
        onClick={(e) => e.currentTarget.hidePopover()}
        className="inset-auto top-[97px] left-md m-0 max-h-[70vh] w-[20rem] overflow-y-auto rounded-md border border-border bg-surface-raised p-xs text-text"
      >
        <nav aria-label="Mis proyectos">
          <ul>
            {proyectos.map(({ owner, repo }) => {
              const marcado = owner === actual.owner && repo === actual.nombre;
              return (
                <li key={`${owner}/${repo}`}>
                  <Link href={`/p/${owner}/${repo}`} aria-current={marcado ? "true" : undefined} className={OPCION}>
                    <Icono
                      nombre="check"
                      className={`shrink-0 text-[16px] text-text-muted ${marcado ? "" : "invisible"}`}
                    />
                    <span className="min-w-0 font-mono text-mono-sm wrap-anywhere">
                      {owner}/{repo}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="mt-xs border-t border-border pt-xs text-label-sm text-text-muted">
          <Link href="/nuevo" className={`${OPCION} hover:text-text`}>
            <Icono nombre="add" className="shrink-0 text-[16px]" />
            Conectar otro repo
          </Link>
          <form action={salir}>
            <button type="submit" className={`${OPCION} hover:text-text`}>
              <Icono nombre="logout" className="shrink-0 text-[16px]" />
              Salir
            </button>
          </form>
        </div>
      </div>
    </>
  );
}
