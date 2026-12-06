/** HU-12 · Vista de equipo (pantalla de Stitch "Equipo"). */
import Link from "next/link";
import { haceCuanto, vistaEquipo, type Proyecto } from "@/domain/vista";
import { BotonTarea } from "./editor/controles";
import type { Editor } from "./editor/tipos";
import { Icono } from "./icono";
import { BadgeAgente, ChipPr, LinkGithub, Mono, SenalCruce } from "./ui";

function lista(ids: string[]) {
  return ids.length <= 1 ? (ids[0] ?? "") : `${ids.slice(0, -1).join(", ")} y ${ids.at(-1)}`;
}

const CHICO =
  "inline-flex shrink-0 items-center justify-center rounded-md border border-border bg-surface px-sm py-xs text-label-sm text-text transition-colors hover:bg-background disabled:cursor-not-allowed disabled:opacity-60";

function Columna({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-xs">
      <span className="text-label-sm text-text-muted">{titulo}</span>
      {children}
    </div>
  );
}

const Ninguna = () => <span className="text-body-md text-text-muted">Ninguna</span>;

export function Equipo({ proyecto, base, editor }: { proyecto: Proyecto; base: string; editor?: Editor }) {
  const v = vistaEquipo(proyecto);
  const { datos, enlaces: gh } = proyecto;
  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-md border-b border-border pb-md">
        <div className="flex flex-col gap-xs">
          <h1 className="font-headline text-headline-lg">Equipo</h1>
          <p className="text-body-md text-text-muted">Quién está en qué ahora mismo, humanos y sus agentes</p>
        </div>
        {datos.ultimaSync && (
          <span className="text-label-sm text-text-muted tabular-nums">
            Sincronizado {haceCuanto(datos.ultimaSync, datos.ahora)}
          </span>
        )}
      </header>

      <div className="grid grid-cols-12 items-start gap-lg">
        <section aria-label="Miembros del equipo" className="col-span-8 flex min-w-0 flex-col gap-md">
          {v.miembros.map(({ miembro: m, tareas, ramas, sinItem, ultimaActividad }) => (
            <article key={m.handle} className="flex flex-col gap-md rounded-lg border border-border bg-surface p-md">
              <header className="flex flex-wrap items-center justify-between gap-sm border-b border-border pb-sm">
                <div className="flex flex-wrap items-center gap-sm">
                  <span
                    title={m.nombre}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border bg-surface-raised text-label-sm"
                  >
                    {m.iniciales}
                  </span>
                  <h2 className="font-headline text-headline-md">{m.nombre}</h2>
                  <span className="inline-flex items-center rounded-full border border-border bg-surface-raised px-sm py-xs text-label-sm text-text-muted">
                    {m.rol}
                  </span>
                </div>
                {m.agente ? (
                  <span
                    role="status"
                    className="inline-flex items-center gap-xs rounded-full bg-agent px-sm py-xs text-label-sm text-on-agent"
                  >
                    <Icono nombre="smart_toy" className="text-[14px]" />
                    agente: <span className="font-mono text-mono-sm">{m.agente.id}</span>
                  </span>
                ) : (
                  <span className="text-label-sm text-text-muted">Sin agente conectado</span>
                )}
              </header>

              <div className="grid grid-cols-3 gap-md">
                <Columna titulo="Tareas tomadas">
                  {tareas.length === 0 ? (
                    <Ninguna />
                  ) : (
                    tareas.map((t) => (
                      <div key={`${t.itemId}/${t.id}`} className="flex flex-col items-start gap-xs">
                        <LinkGithub href={t.url} className="font-mono text-mono-sm">
                          {t.itemId} · {t.id}
                        </LinkGithub>
                        <Link
                          href={`${base}/items/${t.itemId}`}
                          className="text-body-md text-text-muted hover:underline"
                        >
                          {t.titulo}
                        </Link>
                        {t.via === "mcp" && <BadgeAgente texto="via mcp" chico />}
                      </div>
                    ))
                  )}
                </Columna>
                <Columna titulo="Ramas activas">
                  {ramas.length === 0 ? (
                    <Ninguna />
                  ) : (
                    ramas.map((r) => (
                      <div key={r.nombre} className="flex flex-col items-start gap-xs">
                        <LinkGithub href={gh.rama(r)} className="font-mono text-mono-sm">
                          {r.nombre}
                        </LinkGithub>
                        {r.pr ? (
                          <ChipPr pr={r.pr} href={gh.pr(r.pr.numero)} />
                        ) : (
                          <span className="text-label-sm text-text-muted">sin PR</span>
                        )}
                      </div>
                    ))
                  )}
                </Columna>
                <Columna titulo="Trabajo sin ítem">
                  {sinItem.length === 0 ? (
                    <Ninguna />
                  ) : (
                    sinItem.map(({ rama: r, aviso }) => (
                      <div key={r.nombre} className="flex flex-col items-start gap-xs">
                        <LinkGithub href={r.pr ? gh.pr(r.pr.numero) : gh.rama(r)} className="font-mono text-mono-sm">
                          {r.pr ? `PR #${r.pr.numero}` : r.nombre}
                        </LinkGithub>
                        <Link
                          href={`${base}/sin-vincular?crear=${encodeURIComponent(r.nombre)}`}
                          className="text-body-md text-text-muted hover:underline"
                        >
                          {aviso ? (
                            <span className="inline-flex items-center gap-xs rounded-full bg-warning px-sm py-xs text-label-sm text-background">
                              <Icono nombre="warning" className="text-[14px]" />
                              Toca {lista(aviso.items)}
                            </span>
                          ) : (
                            (r.pr?.titulo ?? haceCuanto(r.ultimoCommit, datos.ahora))
                          )}
                        </Link>
                      </div>
                    ))
                  )}
                </Columna>
              </div>

              <footer className="flex items-center justify-end border-t border-border pt-xs">
                <span className="text-label-sm text-text-muted tabular-nums">
                  Última actividad: {ultimaActividad ? haceCuanto(ultimaActividad, datos.ahora) : "sin registro"}
                </span>
              </footer>
            </article>
          ))}
        </section>

        <aside
          aria-label="Tareas libres y bloqueadas"
          className="col-span-4 flex flex-col gap-md rounded-lg border border-border bg-surface p-md"
        >
          <div className="flex flex-col gap-xs border-b border-border pb-sm">
            <h2 className="font-headline text-headline-md tabular-nums">Tareas libres ({v.totalLibres})</h2>
            <p className="text-label-sm text-text-muted">Para responder: ¿y yo qué hago?</p>
          </div>

          <div className="flex flex-col gap-sm">
            {v.libres.length === 0 && <span className="text-body-md text-text-muted">No quedan tareas libres.</span>}
            {v.libres.map((g) => (
              <div
                key={g.item.id}
                className="flex items-center justify-between gap-sm rounded-md border border-border bg-surface-raised p-sm"
              >
                <div className="flex min-w-0 flex-col gap-xs">
                  <Link href={`${base}/items/${g.item.id}`} className="flex min-w-0 flex-col gap-xs hover:underline">
                    <span className="flex items-center gap-sm">
                      <Mono className="text-text-muted">{g.item.id}</Mono>
                      {g.conCruce && <SenalCruce />}
                    </span>
                    <span className="truncate text-body-md">{g.item.titulo}</span>
                  </Link>
                  <span className="flex flex-wrap items-center gap-sm text-label-sm text-text-muted">
                    {g.libres.map((t) => (
                      <LinkGithub key={t.id} href={t.url} titulo={t.titulo} className="font-mono text-mono-sm">
                        {t.id}
                      </LinkGithub>
                    ))}
                    {g.libres.length === 1 ? "libre" : "libres"}
                  </span>
                </div>
                {editor ? (
                  <BotonTarea editor={editor} itemId={g.item.id} taskId={g.libres[0]!.id} op="tomar" />
                ) : (
                  <button type="button" disabled title="Demo de solo lectura" className={CHICO}>
                    Tomar
                  </button>
                )}
              </div>
            ))}
          </div>

          {v.bloqueadas.length > 0 && (
            <div className="flex flex-col gap-sm border-t border-border pt-md">
              <h3 className="text-label-sm text-text-muted tabular-nums">Bloqueadas ({v.bloqueadas.length})</h3>
              {v.bloqueadas.map((b) => {
                const quien = b.espera?.asignado ? proyecto.miembro(b.espera.asignado).nombre : null;
                const espera = b.espera ? `espera ${b.espera.id}${quien ? ` (${quien})` : ""}` : "bloqueada";
                return (
                  <div
                    key={`${b.itemId}/${b.id}`}
                    className="flex items-center justify-between gap-sm rounded-md border border-border bg-background p-sm"
                  >
                    <div className="flex min-w-0 flex-col gap-xs">
                      <LinkGithub href={b.url} className="font-mono text-mono-sm text-text-muted">
                        {b.itemId} · {b.id}
                      </LinkGithub>
                      <Link href={`${base}/items/${b.itemId}`} className="truncate text-body-md hover:underline">
                        {b.titulo}
                      </Link>
                      <span className="inline-flex items-center gap-xs text-label-sm text-warning">
                        <Icono nombre="lock" className="text-[14px]" />
                        {espera}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled
                      title={`Bloqueada: ${espera}`}
                      className="inline-flex shrink-0 cursor-not-allowed items-center justify-center rounded-md px-sm py-xs text-label-sm text-text-muted"
                    >
                      Tomar
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </aside>
      </div>
    </>
  );
}
