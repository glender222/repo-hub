"use client";

import Link from "next/link";
import { useActionState, useMemo, useState } from "react";
import { Icono } from "@/components/icono";
import { PRECIO_TEAM } from "@/domain/planes";
import { claveSugerida as sugerir, esClaveValida } from "@/domain/clave";
import type { RepoDisponible } from "@/services/proyectos";
import { crear, type EstadoForm } from "./acciones";

const ENTRADA =
  "w-full rounded-md border border-border bg-background px-sm py-sm font-mono text-mono-sm text-text focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none";

export function FormularioNuevo({
  repos,
  hayProyectos,
  sinCupo,
}: {
  repos: RepoDisponible[];
  hayProyectos: boolean;
  /** Ya usa su proyecto del plan Gratis: este tiene que ser Team (HU-18). */
  sinCupo: boolean;
}) {
  const [estado, accion, enviando] = useActionState<EstadoForm, FormData>(crear, { error: null });
  const [busqueda, setBusqueda] = useState("");
  const [elegido, setElegido] = useState<string | null>(repos[0]?.completo ?? null);
  const [clave, setClave] = useState(repos[0] ? sugerir(repos[0].completo.split("/")[1]!) : "");
  const [claveTocada, setClaveTocada] = useState(false);
  const visibles = useMemo(
    () => repos.filter((r) => r.completo.toLowerCase().includes(busqueda.trim().toLowerCase())).slice(0, 8),
    [repos, busqueda],
  );
  const claveValida = esClaveValida(clave);
  const [team, setTeam] = useState(false);

  function elegir(r: RepoDisponible) {
    setElegido(r.completo);
    if (!claveTocada) setClave(sugerir(r.completo.split("/")[1]!));
  }

  return (
    <form action={accion} className="flex flex-col gap-lg">
      <input type="hidden" name="repo" value={elegido ?? ""} />

      <section
        aria-labelledby="t-repo"
        className="flex flex-col gap-md rounded-lg border border-border bg-surface p-md"
      >
        <h2 id="t-repo" className="border-b border-border pb-sm font-headline text-headline-md">
          Repositorio
        </h2>
        <div className="relative">
          <Icono
            nombre="search"
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[18px] text-text-muted"
          />
          <input
            type="search"
            aria-label="Buscar en tus repositorios"
            placeholder="Buscar en tus repositorios…"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            className="w-full rounded-md border border-border bg-background py-sm pr-md pl-10 text-body-md text-text placeholder:text-text-muted focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
          />
        </div>
        <ul role="listbox" aria-label="Repositorios de GitHub" className="flex flex-col gap-sm">
          {visibles.length === 0 && (
            <li className="px-sm py-md text-center text-body-md text-text-muted">
              {repos.length === 0
                ? "No encontramos repos donde puedas escribir. Crea uno en GitHub y vuelve a esta página."
                : "Ningún repo coincide con la búsqueda."}
            </li>
          )}
          {visibles.map((r) => {
            const sel = r.completo === elegido;
            return (
              <li
                key={r.completo}
                role="option"
                aria-selected={sel}
                tabIndex={0}
                onClick={() => elegir(r)}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), elegir(r))}
                className={`flex cursor-pointer flex-wrap items-center justify-between gap-md rounded-md border p-sm transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
                  sel ? "border-text-muted bg-surface-raised" : "border-border bg-background hover:bg-surface-raised"
                }`}
              >
                <div className="flex min-w-0 items-center gap-sm">
                  <Icono
                    nombre={sel ? "check_circle" : "radio_button_unchecked"}
                    className={`shrink-0 text-[18px] ${sel ? "text-text" : "text-text-muted"}`}
                  />
                  <span className="truncate font-mono text-mono-sm">{r.completo}</span>
                  {r.privado && (
                    <span className="inline-flex items-center gap-xs rounded-full border border-border bg-surface-raised px-sm py-xs text-label-sm text-text-muted">
                      <Icono nombre="lock" className="text-[12px]" />
                      privado
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section
        aria-labelledby="t-config"
        className="flex flex-col gap-md rounded-lg border border-border bg-surface p-md"
      >
        <h2 id="t-config" className="border-b border-border pb-sm font-headline text-headline-md">
          Configuración
        </h2>
        <div className="flex flex-col gap-xs">
          <label htmlFor="clave" className="text-label-sm text-text-muted">
            Clave de IDs
          </label>
          <div className="flex flex-wrap items-center gap-md">
            <input
              id="clave"
              name="clave"
              required
              maxLength={10}
              value={clave}
              aria-invalid={!claveValida}
              onChange={(e) => {
                setClaveTocada(true);
                setClave(e.target.value.toUpperCase());
              }}
              className={`${ENTRADA} w-32 uppercase`}
            />
            <span className="text-label-sm text-text-muted">
              {claveValida ? (
                <>
                  Los ítems serán <span className="font-mono text-mono-sm text-text">{clave}-1</span>,{" "}
                  <span className="font-mono text-mono-sm text-text">{clave}-2</span>…
                </>
              ) : (
                "Mayúsculas, empieza con letra, de 2 a 10 caracteres."
              )}
            </span>
          </div>
        </div>
      </section>

      <section
        aria-labelledby="t-pasa"
        className="flex flex-col gap-md rounded-lg border border-border bg-surface p-md"
      >
        <h2 id="t-pasa" className="border-b border-border pb-sm font-headline text-headline-md">
          Qué va a pasar
        </h2>
        <ol className="flex flex-col gap-sm">
          {[
            [
              "fork_right",
              <>
                Se crea la rama <code className="font-mono text-mono-sm">hub</code> (solo{" "}
                <code className="font-mono text-mono-sm">docs/hub/</code>, sin código). Ahí vive la memoria del
                proyecto.
              </>,
            ],
            [
              "description",
              <>
                Se agrega un bloque de Repo Hub en el <code className="font-mono text-mono-sm">AGENTS.md</code> de la
                rama principal. No se sobrescribe nada; si la rama está protegida, se abre un PR.
              </>,
            ],
            [
              "sync",
              <>Primera sincronización: las ramas con actividad en los últimos 30 días aparecerán en Sin vincular.</>,
            ],
          ].map(([icono, texto], i) => (
            <li
              key={i}
              className="flex items-start gap-sm rounded-md border border-border bg-background p-sm text-body-md"
            >
              <Icono nombre={icono as string} className="shrink-0 text-[18px] text-text-muted" />
              <p>
                <span className="font-mono text-mono-sm text-text-muted">{i + 1}.</span> {texto}
              </p>
            </li>
          ))}
        </ol>
      </section>

      {sinCupo && (
        <section
          aria-labelledby="t-plan"
          className="flex flex-col gap-sm rounded-lg border border-l-4 border-border border-l-warning bg-surface p-md"
        >
          <h2 id="t-plan" className="font-headline text-headline-md">
            Llegaste al límite del plan Gratis
          </h2>
          <p className="text-body-md text-text-muted">
            El plan Gratis incluye 1 proyecto por owner y ya tienes uno. Este puede ir con el plan Team ({PRECIO_TEAM}),
            sin límite de proyectos, miembros ni onboardings.
          </p>
          <label className="flex items-center gap-sm text-body-md">
            <input
              type="checkbox"
              name="plan"
              value="team"
              checked={team}
              onChange={(e) => setTeam(e.target.checked)}
              className="accent-primary"
            />
            Crear con el plan Team (cobro simulado: no se cobra nada)
          </label>
        </section>
      )}

      {estado.error && (
        <p
          role="alert"
          className="rounded-md border border-danger/40 bg-danger/10 px-md py-sm text-body-md text-danger"
        >
          {estado.error}
        </p>
      )}

      <footer className="flex items-center justify-end gap-md pt-xs">
        {hayProyectos && (
          <Link
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-border bg-surface-raised px-md py-sm text-label-sm hover:bg-surface"
          >
            Cancelar
          </Link>
        )}
        <button
          type="submit"
          disabled={!elegido || !claveValida || enviando || (sinCupo && !team)}
          className="inline-flex items-center justify-center gap-sm rounded-md bg-primary px-md py-sm text-label-sm text-on-primary transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {enviando && <Icono nombre="progress_activity" className="animate-spin text-[16px]" />}
          {enviando ? "Creando…" : "Crear proyecto"}
        </button>
      </footer>
    </form>
  );
}
