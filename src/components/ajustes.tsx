/** Ajustes del proyecto (pantalla de Stitch): plan, proyecto, equipo, mi agente (HU-13) y sincronización. */
import type { ReactNode } from "react";
import type { Proyecto } from "@/domain/vista";
import { FormConfig, MiAgente, type TokenVista } from "./editor/ajustes";
import type { Editor } from "./editor/tipos";
import { Icono } from "./icono";
import { BOTON_SECUNDARIO, Mono } from "./ui";

function Tarjeta({ titulo, extra, children }: { titulo: ReactNode; extra?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-md rounded-lg border border-border bg-surface p-md">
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
  tokens,
  productos,
  urlMcp,
}: {
  proyecto: Proyecto;
  editor?: Editor;
  plan: "gratis" | "team";
  tokens: TokenVista[];
  productos: readonly string[];
  urlMcp: string;
}) {
  const { datos } = proyecto;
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
              <p className="text-label-sm text-text-muted tabular-nums">
                {datos.miembros.length} de {plan === "team" ? "∞" : 5} miembros · los agentes no pagan asiento
              </p>
            </div>
            {plan === "gratis" && (
              <div className="flex shrink-0 flex-col items-end gap-xs">
                <span title="Sin cobros en el prototipo" className={`${BOTON_SECUNDARIO} cursor-default`}>
                  Ver plan Team
                </span>
                <span className="text-label-sm text-text-muted tabular-nums">US$6 por dev activo al mes</span>
              </div>
            )}
          </div>
        </Tarjeta>

        <Tarjeta titulo="Proyecto">
          <dl className="flex flex-col gap-sm">
            <Fila titulo="Repositorio">
              <a
                href={`https://github.com/${datos.repo.owner}/${datos.repo.nombre}`}
                className="font-mono text-mono-sm text-text hover:underline"
              >
                {datos.repo.owner}/{datos.repo.nombre}
              </a>
            </Fila>
            <Fila titulo="Rama de la plataforma">
              <span className={CHIP}>
                <Icono nombre="lock" className="text-[14px] text-text-muted" />
                hub
              </span>
              <span className="text-label-sm text-text-muted">solo escribe Repo Hub</span>
            </Fila>
            <Fila titulo="Clave de IDs">
              <span className={CHIP}>{datos.config.clave}</span>
            </Fila>
            <Fila titulo="Rama base" ultima>
              <span className={CHIP}>{datos.config.rama_base}</span>
            </Fila>
          </dl>
        </Tarjeta>

        <Tarjeta
          titulo="Equipo"
          extra={<span className="text-label-sm text-text-muted tabular-nums">{datos.miembros.length} miembros</span>}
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
          <div className="flex flex-wrap items-center gap-md pt-xs">
            <span
              title="Las invitaciones llegan en el Sprint 3"
              className={`${BOTON_SECUNDARIO} shrink-0 cursor-default opacity-60`}
            >
              <Icono nombre="link" className="text-[16px]" />
              Copiar link de invitación
            </span>
            <p className="text-label-sm text-text-muted">
              Las invitaciones llegan en el Sprint 3: el link vence en 7 días y verifica el acceso al repo en GitHub.
            </p>
          </div>
        </Tarjeta>

        <Tarjeta titulo="Mi agente">
          <MiAgente editor={editor} url={urlMcp} tokens={tokens} productos={productos} />
        </Tarjeta>

        <Tarjeta
          titulo={
            <>
              Sincronización (<span className="font-mono">config.yml</span>)
            </>
          }
        >
          <FormConfig
            editor={editor}
            inicial={{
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
