"use client";

/** Nuevo proyecto (HU-24): elegir un repo, ver cómo está y qué va a pasar, y conectarlo. */
import Link from "next/link";
import { useActionState, useState, type ReactNode } from "react";
import { Icono } from "@/components/icono";
import { AlertaError, BOTON_DISCRETO, BOTON_PRIMARIO, BOTON_SECUNDARIO, LinkGithub, TextoRepo } from "@/components/ui";
import { claveSugerida, esClaveValida } from "@/domain/clave";
import { bloqueoDe, pasosDeConexion, type Revision } from "@/domain/conexion";
import { enlacesGithub } from "@/domain/enlaces";
import { PRECIO_TEAM } from "@/domain/planes";
import type { RepoDisponible } from "@/services/proyectos";
import { conectar, revisar, type ResultadoRevision } from "./acciones";
import { Listo } from "./listo";

const VISIBLES = 8;
const CAMPO =
  "rounded-md border border-border bg-background px-sm py-sm font-mono text-mono-sm text-text focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none";

type Elegido = ResultadoRevision & { repo: string };

export function Titulo() {
  return (
    <header className="flex flex-col gap-xs">
      <h1 className="font-headline text-headline-lg">Nuevo proyecto</h1>
      <p className="text-body-md text-text-muted">Conecta un repositorio de GitHub.</p>
    </header>
  );
}

export function NuevoProyecto({
  repos,
  elegido: inicial,
  hayProyectos,
  sinCupo,
  permisosGithub,
}: {
  repos: RepoDisponible[];
  elegido: Elegido | null;
  hayProyectos: boolean;
  /** Ya usa su proyecto del plan Gratis: este tiene que ser Team (HU-18). */
  sinCupo: boolean;
  /** Página de GitHub donde una organización le da acceso a Repo Hub. */
  permisosGithub: string;
}) {
  const [estado, accion, enviando] = useActionState(conectar, { repo: "", conexion: null, error: null });
  const [elegido, setElegido] = useState(inicial);

  async function elegir(repo: string) {
    setElegido({ repo, revision: null, error: null });
    const r = await revisar(repo).catch(() => ({
      revision: null,
      error: "No se pudo revisar el repo. Prueba de nuevo.",
    }));
    // Si entretanto eligió otro, este resultado ya no vale.
    setElegido((actual) => (actual?.repo === repo ? { repo, ...r } : actual));
  }

  if (estado.conexion) return <Listo conexion={estado.conexion} />;
  const revision = elegido?.revision;
  const bloqueo = revision && bloqueoDe(revision);
  return (
    <>
      <Titulo />
      <Seccion titulo="Repositorio">
        {elegido ? (
          <RepoElegido elegido={elegido} enfocar={elegido.repo !== inicial?.repo} cambiar={() => setElegido(null)} />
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
      </Seccion>

      {revision && !bloqueo && (
        <form key={elegido!.repo} action={accion} className="flex flex-col gap-lg">
          <input type="hidden" name="repo" value={elegido!.repo} />
          <Conectar
            revision={revision}
            sinCupo={sinCupo}
            enviando={enviando}
            error={estado.repo === elegido!.repo ? estado.error : null}
          >
            {hayProyectos && (
              <Link href="/" className={BOTON_SECUNDARIO}>
                Cancelar
              </Link>
            )}
          </Conectar>
        </form>
      )}
    </>
  );
}

function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section aria-label={titulo} className="flex flex-col gap-md rounded-lg border border-border bg-surface p-md">
      <h2 className="border-b border-border pb-sm font-headline text-headline-md">{titulo}</h2>
      {children}
    </section>
  );
}

function Campo({
  id,
  etiqueta,
  ayuda,
  children,
}: {
  id: string;
  etiqueta: string;
  ayuda: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-[14rem] flex-1 flex-col items-start gap-xs">
      <label htmlFor={id} className="text-label-sm text-text-muted">
        {etiqueta}
      </label>
      {children}
      <span id={`ayuda-${id}`} className="text-label-sm text-text-muted">
        {ayuda}
      </span>
    </div>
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

function Visibilidad({ privado }: { privado: boolean }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-xs rounded-full border border-border bg-surface-raised px-sm py-xs text-label-sm text-text-muted">
      <Icono nombre={privado ? "lock" : "public"} className="text-[12px]" />
      {privado ? "privado" : "público"}
    </span>
  );
}

function RepoElegido({
  elegido,
  enfocar,
  cambiar,
}: {
  elegido: Elegido;
  /** Al elegirlo en la lista, su fila desaparece: el foco pasa a "Cambiar". */
  enfocar: boolean;
  cambiar: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-md rounded-md border border-text-muted bg-surface-raised p-sm">
      <div className="flex min-w-0 items-center gap-sm">
        <Icono nombre="check_circle" className="shrink-0 text-[18px]" />
        <span className="min-w-0 truncate font-mono text-mono-sm">{elegido.repo}</span>
        {elegido.revision && <Visibilidad privado={elegido.revision.privado} />}
      </div>
      <button type="button" autoFocus={enfocar} onClick={cambiar} className={BOTON_DISCRETO}>
        Cambiar
      </button>
    </div>
  );
}

/** Configuración, qué va a pasar y el botón, para un repo que se puede conectar. */
function Conectar({
  revision: r,
  sinCupo,
  enviando,
  error,
  children,
}: {
  revision: Revision;
  sinCupo: boolean;
  enviando: boolean;
  error: string | null;
  children: ReactNode;
}) {
  const [clave, setClave] = useState(() => claveSugerida(r.nombre));
  const [team, setTeam] = useState(false);
  const propia = r.hub !== "ajena" ? r.hub : null;
  const claveValida = propia !== null || esClaveValida(clave);
  return (
    <>
      <Seccion titulo="Configuración">
        {propia ? (
          <p className="text-body-md text-text-muted">
            <TextoRepo>{`La clave \`${propia.clave}\` y la rama base \`${propia.ramaBase}\` son las de la rama \`hub\` que ya tiene.`}</TextoRepo>
          </p>
        ) : (
          <div className="flex flex-wrap gap-md">
            <Campo
              id="clave"
              etiqueta="Clave de IDs"
              ayuda={
                claveValida ? (
                  <TextoRepo>{`Los ítems serán \`${clave}-1\`, \`${clave}-2\`…`}</TextoRepo>
                ) : (
                  "Mayúsculas, empieza con letra, de 2 a 10 caracteres."
                )
              }
            >
              <input
                id="clave"
                name="clave"
                required
                maxLength={10}
                value={clave}
                aria-invalid={!claveValida}
                aria-describedby="ayuda-clave"
                onChange={(e) => setClave(e.target.value.toUpperCase())}
                className={`${CAMPO} w-32 uppercase`}
              />
            </Campo>
            {r.ramas.length > 0 && (
              <Campo id="rama_base" etiqueta="Rama base" ayuda="Las demás ramas se comparan con ella.">
                <select
                  id="rama_base"
                  name="rama_base"
                  defaultValue={r.ramas[0]}
                  aria-describedby="ayuda-rama_base"
                  className={`${CAMPO} max-w-full`}
                >
                  {r.ramas.map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </Campo>
            )}
          </div>
        )}
      </Seccion>

      <Seccion titulo="Qué va a pasar">
        <ol className="flex flex-col gap-sm">
          {pasosDeConexion(r).map((p, i) => (
            <li key={p.icono} className="flex items-start gap-sm text-body-md">
              <span className="font-mono text-mono-sm leading-[21px] text-text-muted tabular-nums">{i + 1}.</span>
              <Icono nombre={p.icono} className="shrink-0 text-[18px] leading-[21px] text-text-muted" />
              <p>
                <TextoRepo>{p.texto}</TextoRepo>
              </p>
            </li>
          ))}
        </ol>
      </Seccion>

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

      {error && <AlertaError>{error}</AlertaError>}

      <footer className="flex items-center justify-end gap-md pt-xs">
        {children}
        <button type="submit" disabled={!claveValida || enviando || (sinCupo && !team)} className={BOTON_PRIMARIO}>
          {enviando && <Icono nombre="progress_activity" className="animate-spin text-[16px]" />}
          {enviando ? "Conectando…" : "Crear proyecto"}
        </button>
      </footer>
    </>
  );
}
