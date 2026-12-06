import Link from "next/link";
import type { EstadoTarea } from "@/domain/estados";
import { RUTAS } from "@/domain/markdown";
import {
  detalleItem,
  fechaCorta,
  getItemSalida,
  haceCuanto,
  plural,
  type Proyecto,
  type TareaVista,
} from "@/domain/vista";
import { BotonCopiar } from "./aviso-cruce";
import {
  BotonTarea,
  CancelarItem,
  CheckTarea,
  NuevaDecisionForm,
  NuevaTarea,
  SelectorEstado,
} from "./editor/controles";
import { ModalItem } from "./editor/modal-item";
import type { Editor } from "./editor/tipos";
import { Icono } from "./icono";
import { AvisosDeCruce } from "./tablero";
import {
  Avatar,
  BadgeAgente,
  BadgeEstado,
  BOTON_PRIMARIO,
  BOTON_SECUNDARIO,
  ChipPr,
  ChipRama,
  ChipTipo,
  LinkGithub,
  Mono,
  Seccion,
} from "./ui";

export function Detalle({
  proyecto,
  base,
  id,
  editor,
}: {
  proyecto: Proyecto;
  base: string;
  id: string;
  /** Sin editor (la demo), los controles se muestran deshabilitados. */
  editor?: Editor;
}) {
  const d = detalleItem(proyecto, id)!;
  const { item } = d;
  const gh = proyecto.enlaces;
  const owner = proyecto.miembro(item.owner);
  const ahora = proyecto.datos.ahora;
  const hechas = d.tareas.filter((t) => t.estado === "hecha").length;
  const llamada = `get_item("${item.id}")`;

  return (
    <>
      <header className="flex flex-col gap-sm border-b border-border pb-md">
        <nav aria-label="Ruta de navegación" className="flex items-center gap-xs text-text-muted">
          <Link href={base} className="text-label-sm transition-colors hover:text-text">
            Tablero
          </Link>
          <span className="text-label-sm" aria-hidden>
            /
          </span>
          <Mono className="text-text">{item.id}</Mono>
        </nav>

        <div className="flex flex-wrap items-start justify-between gap-md">
          <div className="flex flex-col gap-xs">
            <div className="flex flex-wrap items-center gap-sm">
              <Mono className="text-text-muted">{item.id}</Mono>
              <h1 className="font-headline text-headline-lg">{item.titulo}</h1>
              <ChipTipo tipo={item.tipo} />
              <BadgeEstado estado={item.estado} />
              <div className="flex items-center gap-xs">
                <Avatar miembro={owner} />
                <span className="text-label-sm text-text-muted">{owner.nombre}</span>
              </div>
            </div>
            <div className="flex items-center gap-xs text-text-muted">
              <Icono nombre="lock" className="text-[14px]" />
              <p className="text-label-sm">
                Gestionado por Repo Hub · rama <Mono>hub</Mono> ·{" "}
                <LinkGithub href={gh.item(item.id)} className="font-mono text-mono-sm text-text">
                  {RUTAS.item(item.id)}
                </LinkGithub>{" "}
                · <LinkGithub href={gh.historialItem(item.id)}>Historial</LinkGithub>
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-sm">
            {editor ? (
              <>
                <SelectorEstado editor={editor} itemId={item.id} estado={item.estado} />
                {item.estado !== "cancelada" && <CancelarItem editor={editor} itemId={item.id} />}
                <ModalItem
                  editor={editor}
                  items={proyecto.datos.items}
                  siguienteId={item.id}
                  item={item}
                  boton="editar"
                />
              </>
            ) : (
              <>
                <button type="button" disabled title="Demo de solo lectura" className={BOTON_SECUNDARIO}>
                  Cancelar ítem
                </button>
                <button type="button" disabled title="Demo de solo lectura" className={BOTON_PRIMARIO}>
                  <Icono nombre="edit" className="text-[16px]" />
                  Editar ítem
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <AvisosDeCruce proyecto={proyecto} base={base} editor={editor} itemActual={item.id} />

      <div className="grid grid-cols-12 items-start gap-lg">
        <div className="col-span-8 flex min-w-0 flex-col gap-lg">
          <Seccion
            id="tareas"
            titulo="Tareas"
            extra={
              <span className="text-label-sm text-text-muted tabular-nums">
                {hechas}/{d.tareas.length} hechas
              </span>
            }
          >
            <div className="flex flex-col gap-sm">
              {d.tareas.length === 0 && <p className="text-body-md text-text-muted">Este ítem no tiene tareas.</p>}
              {d.tareas.map((t) => (
                <FilaTarea key={t.id} tarea={t} proyecto={proyecto} itemId={item.id} editor={editor} />
              ))}
              {editor && item.estado !== "cancelada" && (
                <NuevaTarea
                  editor={editor}
                  itemId={item.id}
                  tareas={item.tareas.map((t) => ({ id: t.id, titulo: t.titulo }))}
                />
              )}
            </div>
          </Seccion>

          <Seccion
            id="ramas"
            titulo="Ramas y PRs"
            extra={
              <span className="text-label-sm text-text-muted tabular-nums">
                {plural(d.ramas.length, "vinculada", "vinculadas")}
              </span>
            }
          >
            <div className="flex flex-col gap-sm">
              {d.ramas.length === 0 && (
                <p className="text-body-md text-text-muted">Todavía no hay ramas para este ítem.</p>
              )}
              {d.ramas.map((r) => {
                const autor = proyecto.miembro(r.autor);
                return (
                  <div
                    key={r.nombre}
                    className="flex flex-wrap items-center justify-between gap-md rounded-md border border-border bg-surface-raised px-md py-sm"
                  >
                    <ChipRama nombre={r.nombre} href={gh.rama(r)} />
                    <div className="flex shrink-0 items-center gap-md">
                      <div className="flex items-center gap-xs">
                        <Avatar miembro={autor} fondo="bg-surface" />
                        <span className="text-label-sm text-text-muted">{autor.nombre}</span>
                      </div>
                      <span className="text-label-sm text-text-muted tabular-nums">
                        {plural(r.archivos.length, "archivo", "archivos")}
                      </span>
                      {r.pr ? (
                        <ChipPr pr={r.pr} href={gh.pr(r.pr.numero)} />
                      ) : (
                        <span className="inline-flex items-center gap-xs rounded-full border border-border bg-surface px-sm py-xs text-label-sm text-text-muted">
                          sin PR
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </Seccion>

          <Seccion
            id="decisiones"
            titulo="Decisiones"
            extra={
              <span className="text-label-sm text-text-muted tabular-nums">
                {plural(d.decisiones.length, "registrada", "registradas")}
              </span>
            }
          >
            <div className="flex flex-col gap-sm">
              {d.decisiones.length === 0 && <p className="text-body-md text-text-muted">Sin decisiones registradas.</p>}
              {d.decisiones.map((dec) => {
                const autor = proyecto.miembro(dec.autor);
                const porAgente = dec.via === "mcp" && autor.agente;
                return (
                  <details key={dec.id} className="group rounded-md border border-border bg-surface-raised px-md py-sm">
                    <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-md">
                      <div className="flex min-w-0 flex-col gap-xs">
                        <div className="flex items-center gap-sm">
                          <LinkGithub
                            href={gh.decision(dec.id)}
                            className="shrink-0 font-mono text-mono-sm text-text-muted"
                          >
                            {dec.id}
                          </LinkGithub>
                          <span className="text-body-md">{dec.titulo}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-sm">
                          <span className="text-label-sm text-text-muted">
                            Registrada por {porAgente ? `${autor.agente!.producto} de ${autor.nombre}` : autor.nombre}
                          </span>
                          {dec.via === "mcp" && <BadgeAgente texto="via MCP" />}
                        </div>
                      </div>
                      <span className="shrink-0 text-label-sm text-text-muted tabular-nums">
                        {fechaCorta(dec.fecha)}
                      </span>
                    </summary>
                    <dl className="mt-sm flex flex-col gap-sm border-t border-border pt-sm text-body-md">
                      <div>
                        <dt className="text-label-sm text-text-muted">Contexto</dt>
                        <dd>{dec.contexto}</dd>
                      </div>
                      <div>
                        <dt className="text-label-sm text-text-muted">Decisión</dt>
                        <dd>{dec.decision}</dd>
                      </div>
                    </dl>
                  </details>
                );
              })}
              {editor && <NuevaDecisionForm editor={editor} itemId={item.id} />}
            </div>
          </Seccion>

          <Seccion id="actividad" titulo="Actividad" extra={<Mono className="text-text-muted">hub-bot</Mono>}>
            <div className="flex flex-col gap-sm">
              {d.actividad.length === 0 && <p className="text-body-md text-text-muted">Sin actividad todavía.</p>}
              {d.actividad.map((e, n) => {
                const actor = proyecto.miembro(e.actor);
                const texto = e.via === "sistema" ? e.descripcion : `${actor.nombre} ${e.descripcion}`;
                return (
                  <div
                    key={`${e.sha}-${n}`}
                    className={`flex items-center justify-between gap-md py-xs ${n < d.actividad.length - 1 ? "border-b border-border" : ""}`}
                  >
                    <div className="flex min-w-0 items-center gap-sm">
                      <Icono
                        nombre="commit"
                        className={`shrink-0 text-[16px] ${e.via === "mcp" ? "text-agent" : e.via === "ui" ? "text-info" : "text-text-muted"}`}
                      />
                      <span className={`truncate text-body-md ${e.via === "sistema" ? "text-text-muted" : ""}`}>
                        {texto}
                        {e.via === "ui" && " · via ui"}
                      </span>
                      {e.via === "mcp" && <BadgeAgente texto="via mcp" chico />}
                    </div>
                    <div className="flex shrink-0 items-center gap-sm">
                      {e.sha &&
                        // Los commits de la demo son de ejemplo: no existen en el repo.
                        (editor ? (
                          <LinkGithub href={gh.commit(e.sha)} className="font-mono text-mono-sm text-text-muted">
                            {e.sha}
                          </LinkGithub>
                        ) : (
                          <Mono className="text-text-muted">{e.sha}</Mono>
                        ))}
                      <span className="text-label-sm text-text-muted tabular-nums">{haceCuanto(e.creada, ahora)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </Seccion>
        </div>

        <aside
          aria-label="Metadatos del ítem"
          className="col-span-4 flex flex-col gap-md rounded-lg border border-border bg-surface p-md"
        >
          <h2 className="border-b border-border pb-sm font-headline text-headline-md">Metadatos</h2>
          <dl className="flex flex-col gap-md">
            <div className="flex items-center justify-between gap-sm">
              <dt className="text-label-sm text-text-muted">Estado</dt>
              <dd>
                <BadgeEstado estado={item.estado} />
              </dd>
            </div>
            <div className="flex items-center justify-between gap-sm">
              <dt className="text-label-sm text-text-muted">Tipo</dt>
              <dd>
                <ChipTipo tipo={item.tipo} />
              </dd>
            </div>
            <div className="flex items-center justify-between gap-sm">
              <dt className="text-label-sm text-text-muted">Dueño</dt>
              <dd className="flex items-center gap-xs">
                <Avatar miembro={owner} />
                <span className="text-label-sm">{owner.nombre}</span>
              </dd>
            </div>
            <div className="flex flex-col gap-xs">
              <dt className="text-label-sm text-text-muted">Módulos</dt>
              <dd className="flex flex-wrap items-center gap-xs">
                {item.modulos.map((m) => (
                  <Mono key={m} className="rounded-sm border border-border bg-surface-raised px-sm py-xs">
                    {m}
                  </Mono>
                ))}
              </dd>
            </div>
          </dl>
          {item.descripcion && (
            <p className="border-t border-border pt-md text-body-md text-text-muted">{item.descripcion}</p>
          )}

          <div className="flex flex-col gap-sm border-t border-border pt-md">
            <div className="flex items-center gap-xs">
              <Icono nombre="smart_toy" className="text-[16px] text-agent" />
              <h3 className="text-label-sm">Contexto para agentes</h3>
            </div>
            <div className="flex items-center justify-between gap-sm rounded-md border border-border bg-surface-raised p-sm">
              <code className="font-mono text-mono-sm">{llamada}</code>
              <BotonCopiar texto={llamada} etiqueta="Copiar llamada MCP" />
            </div>
            <details className="group">
              <summary className="cursor-pointer text-label-sm text-text-muted hover:text-text">
                Lo que ve un agente vía MCP
              </summary>
              <pre className="mt-sm max-h-96 overflow-auto rounded-md border border-border bg-background p-sm font-mono text-[11px] leading-snug text-text-muted">
                {JSON.stringify(getItemSalida(proyecto, item.id), null, 2)}
              </pre>
            </details>
          </div>
        </aside>
      </div>
    </>
  );
}

const ESTADO_TAREA: Record<EstadoTarea, { texto: string; icono: string; badge: string }> = {
  libre: { texto: "Libre", icono: "lock_open", badge: "border border-dashed border-text-muted text-text-muted" },
  tomada: { texto: "Tomada", icono: "sync", badge: "bg-info text-background" },
  bloqueada: { texto: "Bloqueada", icono: "lock", badge: "bg-warning text-background" },
  hecha: { texto: "Hecha", icono: "check_circle", badge: "bg-success text-background" },
};

const FONDO_TAREA: Record<EstadoTarea, string> = {
  libre: "border-dashed border-text-muted bg-surface",
  tomada: "border-border bg-surface-raised",
  bloqueada: "border-border bg-background",
  hecha: "border-border bg-surface-raised",
};

function FilaTarea({
  tarea: t,
  proyecto,
  itemId,
  editor,
}: {
  tarea: TareaVista;
  proyecto: Proyecto;
  itemId: string;
  editor?: Editor;
}) {
  const asignado = t.asignado ? proyecto.miembro(t.asignado) : null;
  const bloqueada = t.estado === "bloqueada";
  const estado = ESTADO_TAREA[t.estado];
  return (
    <div className={`flex flex-col gap-sm rounded-md border px-md py-sm ${FONDO_TAREA[t.estado]}`}>
      <div className="flex items-center justify-between gap-md">
        <div className="flex min-w-0 items-center gap-sm">
          {editor ? (
            <CheckTarea editor={editor} itemId={itemId} taskId={t.id} hecha={t.hecha} bloqueada={bloqueada} />
          ) : (
            <span
              role="checkbox"
              aria-checked={t.hecha}
              aria-disabled
              aria-label={
                bloqueada ? `${t.id} bloqueada por ${t.depende_de}` : `${t.id} ${t.hecha ? "hecha" : "pendiente"}`
              }
              className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                t.hecha
                  ? "border-success bg-success text-background"
                  : bloqueada
                    ? "border-border"
                    : "border-text-muted"
              }`}
            >
              {t.hecha && <Icono nombre="check" className="text-[12px]" />}
            </span>
          )}
          <LinkGithub
            href={t.url}
            titulo={`${t.id} en el archivo de ${itemId}`}
            className="shrink-0 font-mono text-mono-sm text-text-muted"
          >
            {t.id}
          </LinkGithub>
          <span
            className={`inline-flex shrink-0 items-center gap-xs rounded-full px-sm py-xs text-label-sm ${estado.badge}`}
          >
            <Icono nombre={estado.icono} className="text-[14px]" />
            {estado.texto}
          </span>
          <span className={`truncate text-body-md ${t.hecha ? "text-text-muted line-through" : ""}`}>{t.titulo}</span>
          {bloqueada && (
            <span className="shrink-0 text-label-sm text-text-muted">
              · depende de <Mono>{t.depende_de}</Mono>
            </span>
          )}
        </div>

        {asignado ? (
          <div className="flex shrink-0 items-center gap-xs">
            <Avatar miembro={asignado} fondo="bg-surface" />
            {t.via === "mcp" ? (
              <>
                <BadgeAgente />
                <span className="text-label-sm text-text-muted">via MCP</span>
              </>
            ) : (
              <span className="text-label-sm text-text-muted">{asignado.nombre}</span>
            )}
            {editor && !t.hecha && (t.asignado === editor.yo || editor.esOwner) && (
              <BotonTarea editor={editor} itemId={itemId} taskId={t.id} op="liberar" />
            )}
          </div>
        ) : editor && !t.hecha ? (
          <BotonTarea
            editor={editor}
            itemId={itemId}
            taskId={t.id}
            op="tomar"
            bloqueadaPor={bloqueada ? t.depende_de : null}
          />
        ) : (
          !t.hecha && (
            <button
              type="button"
              disabled
              title={bloqueada ? `Bloqueada por ${t.depende_de}` : "Demo de solo lectura"}
              className={`inline-flex shrink-0 items-center justify-center rounded-md px-md py-xs text-label-sm ${
                bloqueada
                  ? "cursor-not-allowed bg-transparent text-text-muted"
                  : "border border-border bg-surface text-text"
              }`}
            >
              Tomar
            </button>
          )
        )}
      </div>
      <RamaDeTarea tarea={t} proyecto={proyecto} />
    </div>
  );
}

/** El PR o la rama de la tarea; si todavía no tiene, el nombre que la vincula sola. */
function RamaDeTarea({ tarea: t, proyecto }: { tarea: TareaVista; proyecto: Proyecto }) {
  const gh = proyecto.enlaces;
  if (!t.rama && t.hecha) return null;
  return (
    <div className="flex min-w-0 items-center gap-sm pl-lg text-label-sm text-text-muted">
      {t.rama ? (
        t.rama.pr ? (
          <ChipPr pr={t.rama.pr} href={gh.pr(t.rama.pr.numero)} />
        ) : (
          <ChipRama nombre={t.rama.nombre} href={gh.rama(t.rama)} />
        )
      ) : (
        <>
          <span className="shrink-0">Rama sugerida</span>
          <span className="inline-flex min-w-0 items-center gap-xs rounded-sm border border-border px-sm font-mono text-mono-sm">
            <Icono nombre="fork_right" className="shrink-0 text-[14px]" />
            <span className="truncate">{t.ramaSugerida}</span>
            <BotonCopiar texto={t.ramaSugerida} etiqueta={`Copiar el nombre de rama de ${t.id}`} />
          </span>
        </>
      )}
    </div>
  );
}
