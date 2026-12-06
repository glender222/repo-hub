"use client";

/** Elegir un repo que ya existe (HU-24): buscarlo y ver si se puede conectar. */
import Link from "next/link";
import { useState } from "react";
import { Icono } from "@/components/icono";
import { AlertaError, BOTON_DISCRETO, BOTON_PRIMARIO, BOTON_SECUNDARIO, LinkGithub, TextoRepo } from "@/components/ui";
import { bloqueoDe } from "@/domain/conexion";
import { enlacesGithub } from "@/domain/enlaces";
import type { RepoDisponible } from "@/services/proyectos";
import type { ResultadoRevision } from "./acciones";
import { Visibilidad } from "./partes";

const VISIBLES = 8;

export type Elegido = ResultadoRevision & { repo: string };

export function RepoExistente({
  repos,
  elegido,
  enfocar,
  elegir,
  permisosGithub,
}: {
  repos: RepoDisponible[];
  elegido: Elegido | null;
  /** Al elegirlo en la lista, su fila desaparece: el foco pasa a "Cambiar". */
  enfocar: boolean;
  elegir: (repo: string | null) => void;
  /** Página de GitHub donde una organización le da acceso a Repo Hub. */
  permisosGithub: string;
}) {
  const revision = elegido?.revision;
  const bloqueo = revision && bloqueoDe(revision);
  return (
    <>
      {elegido ? (
        <div className="flex items-center justify-between gap-md rounded-md border border-text-muted bg-surface-raised p-sm">
          <div className="flex min-w-0 items-center gap-sm">
            <Icono nombre="check_circle" className="shrink-0 text-[18px]" />
            <span className="min-w-0 truncate font-mono text-mono-sm">{elegido.repo}</span>
            {revision && <Visibilidad privado={revision.privado} />}
          </div>
          <button type="button" autoFocus={enfocar} onClick={() => elegir(null)} className={BOTON_DISCRETO}>
            Cambiar
          </button>
        </div>
      ) : (
        <Buscador repos={repos} elegir={elegir} permisosGithub={permisosGithub} />
      )}
      <div aria-live="polite" className="empty:hidden">
        {elegido && !revision && !elegido.error && (
          <p className="flex items-center gap-sm text-body-md text-text-muted">
            <Icono nombre="progress_activity" className="animate-spin text-[16px]" />
            Revisando el repo…
          </p>
        )}
        {elegido?.error && <AlertaError>{elegido.error}</AlertaError>}
        {bloqueo && (
          <div className="flex flex-wrap items-center justify-between gap-md rounded-md border border-l-4 border-border border-l-warning bg-background p-md">
            <div className="flex min-w-0 flex-1 items-start gap-sm">
              <Icono nombre="warning" className="shrink-0 text-[20px] text-warning" />
              <p className="text-body-md">
                <TextoRepo>{bloqueo.texto}</TextoRepo>
              </p>
            </div>
            {bloqueo.abrir === "proyecto" && (
              <Link href={`/p/${revision.owner}/${revision.nombre}`} className={BOTON_PRIMARIO}>
                Abrir el proyecto
              </Link>
            )}
            {bloqueo.abrir === "rama_hub" && (
              <LinkGithub href={enlacesGithub(revision).arbol("hub")} className={BOTON_SECUNDARIO}>
                Ver la rama hub
              </LinkGithub>
            )}
          </div>
        )}
      </div>
    </>
  );
}

function Buscador({
  repos,
  elegir,
  permisosGithub,
}: {
  repos: RepoDisponible[];
  elegir: (repo: string) => void;
  permisosGithub: string;
}) {
  const [busqueda, setBusqueda] = useState("");
  const coinciden = repos.filter((r) => r.completo.toLowerCase().includes(busqueda.trim().toLowerCase()));
  return (
    <>
      <div className="relative">
        <Icono
          nombre="search"
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[18px] text-text-muted"
        />
        <input
          type="search"
          autoFocus
          aria-label="Buscar en tus repositorios"
          placeholder={`Buscar en tus ${repos.length} repositorios…`}
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          className="w-full rounded-md border border-border bg-background py-sm pr-md pl-10 text-body-md text-text placeholder:text-text-muted focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
        />
      </div>
      <ul aria-label="Repositorios de GitHub" className="flex flex-col gap-sm">
        {coinciden.slice(0, VISIBLES).map((r) => (
          <li key={r.completo}>
            <button
              type="button"
              onClick={() => elegir(r.completo)}
              className="flex w-full items-center justify-between gap-md rounded-md border border-border bg-background p-sm text-left transition-colors hover:bg-surface-raised focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
            >
              <span className="min-w-0 truncate font-mono text-mono-sm">{r.completo}</span>
              <Visibilidad privado={r.privado} />
            </button>
          </li>
        ))}
      </ul>
      <p className="text-label-sm text-text-muted">
        {coinciden.length > VISIBLES
          ? `Se ven ${VISIBLES} de ${coinciden.length}, los de actividad más reciente. `
          : coinciden.length === 0
            ? "Ningún repo coincide. "
            : ""}
        ¿Falta uno de una organización?{" "}
        <LinkGithub href={permisosGithub} className="text-text">
          Dale acceso a Repo Hub
        </LinkGithub>
      </p>
    </>
  );
}
