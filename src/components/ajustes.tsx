/** Ajustes del proyecto (pantalla de Stitch): plan, proyecto, equipo, mi agente (HU-13) y sincronización. */
import type { ReactNode } from "react";
import { RUTAS } from "@/domain/rutas";
import { enElLimite, LIMITES_GRATIS, type Plan } from "@/domain/planes";
import { plural, type Proyecto } from "@/domain/vista";
import { FormConfig, MiAgente, type TokenVista } from "./editor/ajustes";
import { CambiarPlan, Invitar } from "./editor/plan";
import type { Editor } from "./editor/tipos";
import { LinkGithub, Mono } from "./ui";

function Tarjeta({
  id,
  titulo,
  extra,
  children,
}: {
  /** Para llegar directo desde otra pantalla. */
  id?: string;
  titulo: ReactNode;
  extra?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} className="flex scroll-mt-lg flex-col gap-md rounded-lg border border-border bg-surface p-md">
      <header className="flex items-center justify-between gap-sm border-b border-border pb-sm">
        <h2 className="font-headline text-headline-md">{titulo}</h2>
        {extra}
      </header>
      {children}
    </section>
  );
}

function Fila({ titulo, children, ultima = false }: { titulo: ReactNode; children: ReactNode; ultima?: boolean }) {
  return (
    <div className={`grid grid-cols-12 items-center gap-md py-xs ${ultima ? "" : "border-b border-border"}`}>
      <dt className="col-span-4 text-label-sm text-text-muted">{titulo}</dt>
      <dd className="col-span-8 flex flex-wrap items-center gap-sm">{children}</dd>
    </div>
  );
}

const CHIP =
  "inline-flex items-center gap-xs rounded-sm border border-border bg-surface-raised px-sm py-xs font-mono text-mono-sm text-text";

export function Ajustes({
  proyecto,
  editor,
  plan,
  uso,
  tokens,
  productos,
  urlMcp,
}: {
  proyecto: Proyecto;
  editor?: Editor;
  plan: Plan;
  /** Uso que no sale del proyecto: proyectos Gratis del owner y onboardings del mes. */
  uso: { proyectos: number; onboardings: number };
  tokens: TokenVista[];
  productos: readonly string[];
  urlMcp: string;
}) {
  const { datos, enlaces: gh } = proyecto;
  const yo = editor?.yo;
  return (
    <>
      <header className="flex flex-col gap-xs border-b border-border pb-md">
        <h1 className="font-headline text-headline-lg">Ajustes</h1>
        <p className="text-body-md text-text-muted">
          Proyecto <Mono className="text-text-muted">{datos.nombre}</Mono>
        </p>
      </header>

      <div className="flex w-full max-w-[880px] flex-col gap-lg">
        <Tarjeta titulo="Plan">
          <div className="flex flex-wrap items-center justify-between gap-md">
            <div className="flex flex-col gap-xs">
              <span className="font-headline text-headline-md">{plan === "team" ? "Plan Team" : "Plan Gratis"}</span>
              <p className="text-label-sm text-text-muted">
                {plan === "team" ? "Sin límites (cobro simulado)" : "Los agentes no pagan asiento"}
              </p>
            </div>
            <CambiarPlan editor={editor} plan={plan} />
          </div>
          <dl className="grid grid-cols-3 gap-sm">
            {(
              [
                ["proyectos", "Proyectos", uso.proyectos],
                ["miembros", "Miembros", datos.miembros.length],
                ["onboardings", "Onboardings este mes", uso.onboardings],
              ] as const
            ).map(([recurso, titulo, usados]) => (
              <div key={recurso} className="flex flex-col gap-xs rounded-md border border-border bg-background p-sm">
                <dt className="text-label-sm text-text-muted">{titulo}</dt>
                <dd
                  className={`text-body-md tabular-nums ${enElLimite(plan, recurso, usados) ? "text-warning" : "text-text"}`}
                >
                  {plan === "team" ? usados : `${usados} de ${LIMITES_GRATIS[recurso]}`}
                </dd>
              </div>
            ))}
          </dl>
        </Tarjeta>

        <Tarjeta titulo="Proyecto">
          <dl className="flex flex-col gap-sm">
            <Fila titulo="Repositorio">
              <LinkGithub href={gh.repo} className="font-mono text-mono-sm">
                {datos.repo.owner}/{datos.repo.nombre}
              </LinkGithub>
            </Fila>
            <Fila titulo="Rama de la plataforma">
              <LinkGithub href={gh.arbol("hub")} icono="lock" className={CHIP}>
                hub
              </LinkGithub>
              <span className="text-label-sm text-text-muted">solo escribe Repo Hub</span>
            </Fila>
            <Fila titulo="Clave de IDs">
              <span className={CHIP}>{datos.config.clave}</span>
            </Fila>
            <Fila titulo="Rama base" ultima>
              <LinkGithub href={gh.arbol(datos.config.rama_base)} icono="fork_right" className={CHIP}>
                {datos.config.rama_base}
              </LinkGithub>
            </Fila>
          </dl>
        </Tarjeta>

        <Tarjeta
          id="equipo"
          titulo="Equipo"
          extra={
            <span className="text-label-sm text-text-muted tabular-nums">
              {plural(datos.miembros.length, "miembro", "miembros")}
            </span>
          }
        >
          <ul className="flex flex-col gap-sm">
            {datos.miembros.map((m) => (
              <li
                key={m.handle}
                className="flex items-center justify-between gap-md rounded-md border border-border bg-background p-sm"
              >
                <div className="flex min-w-0 items-center gap-sm">
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-surface-raised text-label-sm">
                    {m.iniciales}
                  </span>
                  <span className="text-body-md">{m.nombre}</span>
                  <Mono className="text-text-muted">@{m.handle}</Mono>
                </div>
                <span className="inline-flex items-center rounded-full border border-border bg-surface-raised px-sm py-xs text-label-sm text-text-muted">
                  {m.rol}
                  {m.handle === yo ? " (tú)" : ""}
                </span>
              </li>
            ))}
          </ul>
          <Invitar editor={editor} lleno={enElLimite(plan, "miembros", datos.miembros.length)} />
        </Tarjeta>

        <Tarjeta id="mi-agente" titulo="Mi agente">
          <MiAgente editor={editor} url={urlMcp} tokens={tokens} productos={productos} />
        </Tarjeta>

        <Tarjeta
          titulo={
            <>
              Sincronización (<span className="font-mono">config.yml</span>)
            </>
          }
          extra={
            <LinkGithub href={gh.archivo(RUTAS.config)} className="text-label-sm text-text-muted">
              Ver archivo
            </LinkGithub>
          }
        >
          <FormConfig
            editor={editor}
            inicial={{
              rama_base: datos.config.rama_base,
              ramas_ignoradas: datos.config.ramas_ignoradas,
              archivos_ignorados: datos.config.archivos_ignorados,
              dias_actividad: datos.config.dias_actividad,
            }}
          />
        </Tarjeta>
      </div>
    </>
  );
}
