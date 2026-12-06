import { BotonSincronizar } from "./editor/controles";
import { ModalItem } from "./editor/modal-item";
import type { Editor } from "./editor/tipos";
import Link from "next/link";
import { RUTAS } from "@/domain/rutas";
import { haceCuanto, plural, tablero, type ItemResumen, type Proyecto } from "@/domain/vista";
import { AvisoCruce } from "./aviso-cruce";
import { Icono } from "./icono";
import { PrimerosPasos } from "./primeros-pasos";
import {
  Avatar,
  BadgeAgente,
  BOTON_PRIMARIO,
  BOTON_SECUNDARIO,
  ChipTipo,
  ESTADO_ITEM,
  LinkGithub,
  Mono,
  SenalCruce,
} from "./ui";

export function AvisosDeCruce({
  proyecto,
  base,
  editor,
  itemActual,
}: {
  proyecto: Proyecto;
  base: string;
  editor?: Editor;
  itemActual?: string;
}) {
  const avisos = itemActual ? proyecto.avisos.filter((a) => a.items.includes(itemActual)) : proyecto.avisos;
  return avisos.map((a) => {
    const rama = proyecto.ramas.find((r) => r.nombre === a.rama);
    const autor = a.autor ? proyecto.miembro(a.autor).nombre : null;
    const otros = itemActual ? a.items.filter((i) => i !== itemActual) : a.items;
    const que = itemActual ? a.archivos.join(", ") : a.modulos.join(", ");
    return (
      <AvisoCruce
        key={a.rama}
        descartar={editor ? { owner: editor.owner, repo: editor.repo, rama: a.rama, items: a.items } : undefined}
        acciones={
          a.tipo === "sin_item" ? (
            <Link href={`${base}/sin-vincular#${encodeURIComponent(a.rama)}`} className={BOTON_SECUNDARIO}>
              Ver en Sin vincular
            </Link>
          ) : (
            a.items[0] &&
            a.items[0] !== itemActual && (
              <Link href={`${base}/items/${a.items[0]}`} className={BOTON_SECUNDARIO}>
                Ver {a.items[0]}
              </Link>
            )
          )
        }
      >
        Cruce: {itemActual ? "" : "la rama "}
        {rama ? (
          <LinkGithub href={proyecto.enlaces.rama(rama)} className="font-mono text-mono-sm">
            {a.rama}
          </LinkGithub>
        ) : (
          <Mono>{a.rama}</Mono>
        )}{" "}
        ({a.tipo === "sin_item" ? "sin ítem" : "fuera de su plan"}
        {autor ? `, ${autor}` : ""}) toca <Mono>{que}</Mono>,{" "}
        {itemActual ? (
          <>
            módulo de este ítem
            {otros.length > 0 && (
              <>
                {" "}
                y de{" "}
                {otros.map((i, n) => (
                  <span key={i}>
                    {n > 0 && (n === otros.length - 1 ? " y " : ", ")}
                    <Mono>{i}</Mono>
                  </span>
                ))}
              </>
            )}
          </>
        ) : (
          <>
            módulo de{" "}
            {otros.map((i, n) => (
              <span key={i}>
                {n > 0 && (n === otros.length - 1 ? " y " : ", ")}
                <Mono>{i}</Mono>
              </span>
            ))}
          </>
        )}
      </AvisoCruce>
    );
  });
}

export function Tablero({
  proyecto,
  base,
  verCanceladas,
  editor,
  siguienteId,
}: {
  proyecto: Proyecto;
  base: string;
  verCanceladas: boolean;
  /** Sin editor (la demo), "Nuevo ítem" se muestra deshabilitado. */
  editor?: Editor;
  siguienteId?: string;
}) {
  const t = tablero(proyecto);
  const { datos } = proyecto;
  // Sin una sincronización buena no se sabe si el plan está vacío: se ve el motivo arriba.
  const vacio = datos.items.length === 0 && datos.ultimaSync !== null;
  const nuevoItem =
    editor && siguienteId ? (
      <ModalItem editor={editor} items={datos.items} siguienteId={siguienteId} boton="nuevo" />
    ) : (
      <button type="button" disabled title="Demo de solo lectura" className={BOTON_PRIMARIO}>
        <Icono nombre="add" className="text-[16px]" />
        Nuevo ítem
      </button>
    );
  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-md border-b border-border pb-md">
        <div className="flex flex-col gap-xs">
          <h1 className="font-headline text-headline-lg">Tablero</h1>
          <p className="text-body-md text-text-muted">
            Coordinación docs-as-code en{" "}
            <LinkGithub href={proyecto.enlaces.arbol("hub", RUTAS.items)} className="font-mono text-mono-sm text-text">
              {RUTAS.items}/
            </LinkGithub>{" "}
            · rama <Mono className="text-text">hub</Mono>
          </p>
        </div>
        <div className="flex items-center gap-sm">
          {datos.ultimaSync && (
            <span className="text-label-sm text-text-muted tabular-nums">
              Sincronizado {haceCuanto(datos.ultimaSync, datos.ahora)}
            </span>
          )}
          {editor ? (
            <BotonSincronizar editor={editor} />
          ) : (
            <button type="button" disabled title="Demo de solo lectura" className={BOTON_SECUNDARIO}>
              <Icono nombre="sync" className="text-[16px]" />
              Sincronizar
            </button>
          )}
          {!vacio && nuevoItem}
        </div>
      </header>

      <AvisosDeCruce proyecto={proyecto} base={base} editor={editor} />

      {vacio ? (
        <PrimerosPasos
          base={base}
          nuevoItem={nuevoItem}
          ramas={proyecto.sinVincular.length}
          esOwner={Boolean(editor?.esOwner)}
        />
      ) : (
        <div className="flex flex-col gap-sm">
          {t.canceladas.length > 0 && (
            <div className="flex justify-end">
              <Link
                href={verCanceladas ? base : `${base}?canceladas=1`}
                className="text-label-sm text-text-muted tabular-nums transition-colors hover:text-text"
              >
                {verCanceladas ? "Ocultar canceladas" : `Ver canceladas (${t.canceladas.length})`}
              </Link>
            </div>
          )}

          <section
            aria-label="Columnas del tablero"
            className={`grid items-start gap-md ${verCanceladas ? "grid-cols-5" : "grid-cols-4"}`}
          >
            {[
              ...t.columnas,
              ...(verCanceladas ? [{ estado: "cancelada" as const, titulo: "Cancelada", items: t.canceladas }] : []),
            ].map((c) => (
              <div key={c.estado} className="flex flex-col gap-md">
                <div className="flex items-center justify-between px-xs">
                  <div className="flex items-center gap-sm">
                    <Icono
                      nombre={ESTADO_ITEM[c.estado].icono}
                      className={`text-[16px] ${ESTADO_ITEM[c.estado].color}`}
                    />
                    <h2 className="font-headline text-headline-md">{c.titulo}</h2>
                  </div>
                  <span className="inline-flex items-center justify-center rounded-full border border-border bg-surface-raised px-sm py-xs text-label-sm text-text-muted tabular-nums">
                    {c.items.length}
                  </span>
                </div>
                <div className="flex flex-col gap-md">
                  {c.items.map((i) => (
                    <Tarjeta key={i.id} item={i} proyecto={proyecto} base={base} />
                  ))}
                </div>
              </div>
            ))}
          </section>
        </div>
      )}
    </>
  );
}

function Tarjeta({ item, proyecto, base }: { item: ItemResumen; proyecto: Proyecto; base: string }) {
  const { resumen } = item;
  const color = item.estado === "propuesta" ? "text-text-muted" : ESTADO_ITEM[item.estado].color;
  const completo = item.estado === "hecha";
  return (
    <article className="relative flex flex-col gap-sm rounded-lg border border-border bg-surface p-md transition-colors hover:bg-surface-raised">
      <header className="flex items-center justify-between gap-sm">
        <div className="flex items-center gap-sm">
          <Mono className="text-text-muted">{item.id}</Mono>
          {item.conCruce && <SenalCruce />}
        </div>
        <ChipTipo tipo={item.tipo} />
      </header>

      <div className="flex flex-col gap-xs">
        <h3 className="text-body-md text-pretty text-text">
          <Link href={`${base}/items/${item.id}`} className="after:absolute after:inset-0 focus-visible:outline-none">
            {item.titulo}
          </Link>
        </h3>
        <div className={`flex items-center gap-xs ${color}`}>
          <Icono nombre={completo ? "check_circle" : "checklist"} className="text-[14px]" />
          <span className="text-label-sm tabular-nums">
            {resumen.hechas}/{resumen.total} hechas
          </span>
        </div>
        {(resumen.libres > 0 || resumen.bloqueadas > 0) && (
          <div className="flex items-center gap-xs">
            {resumen.libres > 0 && (
              <span className="inline-flex items-center gap-xs rounded-sm border border-dashed border-border px-sm py-xs text-label-sm text-text-muted tabular-nums">
                {plural(resumen.libres, "libre", "libres")}
              </span>
            )}
            {resumen.bloqueadas > 0 && (
              <span className="inline-flex items-center gap-xs text-label-sm text-warning tabular-nums">
                <Icono nombre="lock" className="text-[14px]" />
                {plural(resumen.bloqueadas, "bloqueada", "bloqueadas")}
              </span>
            )}
          </div>
        )}
      </div>

      <footer className="flex items-center justify-between gap-sm border-t border-border pt-sm">
        {item.participantes.length > 0 ? (
          <div className="flex items-center gap-xs">
            {item.participantes.map((h) => (
              <Avatar key={h} miembro={proyecto.miembro(h)} />
            ))}
            {item.conAgente && <BadgeAgente />}
          </div>
        ) : (
          <span className="text-label-sm text-text-muted">Sin asignar</span>
        )}
        <span className="inline-flex shrink-0 items-center gap-xs rounded-sm border border-border bg-surface-raised px-sm py-xs font-mono text-mono-sm whitespace-nowrap text-text-muted">
          <Icono nombre="fork_right" className="text-[14px]" />
          <span className="tabular-nums">{plural(item.ramas, "rama", "ramas")}</span>
        </span>
      </footer>
    </article>
  );
}
