/** HU-11 · Bandeja Sin vincular: ramas y PRs activos sin ítem (pantalla de Stitch). */
import Link from "next/link";
import { haceCuanto, plural, type Proyecto, type RamaVinculada } from "@/domain/vista";
import { RUTAS } from "@/domain/markdown";
import { borradorDesdeRama, itemsQueComparten, modulosDeArchivos } from "@/domain/sin-vincular";
import { AccionesFila, AsignarSugerido, FormCrearDesdeRama, type OpcionItem } from "./editor/sin-vincular";
import { BotonSincronizar } from "./editor/controles";
import type { Editor } from "./editor/tipos";
import { Icono } from "./icono";
import { Avatar, BOTON_SECUNDARIO, LinkGithub, Mono } from "./ui";

const ACTIVOS = ["propuesta", "en_curso", "en_review"];

function lista(ids: string[]) {
  return ids.length <= 1 ? (ids[0] ?? "") : `${ids.slice(0, -1).join(", ")} y ${ids.at(-1)}`;
}

export function SinVincular({
  proyecto,
  base,
  editor,
  seleccionada,
  siguienteId,
}: {
  proyecto: Proyecto;
  base: string;
  editor?: Editor;
  /** Rama con el panel "Crear ítem desde rama" abierto (?crear=). */
  seleccionada: string | null;
  siguienteId: string;
}) {
  const { datos, sinVincular, enlaces: gh } = proyecto;
  const activos = datos.items.filter((i) => ACTIVOS.includes(i.estado));
  const href = (rama: string | null) =>
    rama ? `${base}/sin-vincular?crear=${encodeURIComponent(rama)}` : `${base}/sin-vincular`;
  const actual = sinVincular.find((r) => r.nombre === seleccionada) ?? null;

  const opcionesDe = (r: RamaVinculada): OpcionItem[] => {
    const sugeridos = itemsQueComparten(r.archivos, activos).map((x) => x.item);
    const resto = activos.filter((i) => !sugeridos.includes(i));
    return [...sugeridos, ...resto].map((i) => ({ id: i.id, titulo: i.titulo }));
  };

  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-md border-b border-border pb-md">
        <div className="flex flex-col gap-xs">
          <h1 className="font-headline text-headline-lg">Sin vincular</h1>
          <p className="text-body-md text-text-muted">
            Ramas y PRs activos (últimos {datos.config.dias_actividad} días) sin ítem asociado. Una rama con PR aparece
            una sola vez.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-sm">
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
        </div>
      </header>

      <div className="grid grid-cols-12 items-start gap-lg">
        <div className={`${actual ? "col-span-7" : "col-span-12"} flex min-w-0 flex-col gap-sm`}>
          <section
            aria-label="Ramas y PRs sin vincular"
            className="flex flex-col gap-sm rounded-lg border border-border bg-surface p-md"
          >
            {sinVincular.length === 0 && (
              <p className="flex items-center gap-sm px-xs py-md text-body-md text-text-muted">
                <Icono nombre="check_circle" className="text-[18px] text-success" />
                Todo el trabajo activo tiene ítem.
              </p>
            )}
            {sinVincular.map((r) => {
              const aviso = proyecto.avisos.find((a) => a.rama === r.nombre);
              const autor = proyecto.miembro(r.autor);
              const elegida = r.nombre === actual?.nombre;
              return (
                <article
                  key={r.nombre}
                  id={r.nombre}
                  className={`flex scroll-mt-lg flex-col gap-sm rounded-md border p-md ${
                    elegida ? "border-primary bg-surface-raised" : "border-border bg-background"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-sm">
                    <div className="flex min-w-0 flex-wrap items-center gap-sm">
                      {r.pr ? (
                        <>
                          <Icono nombre="merge" className="shrink-0 text-[18px] text-info" />
                          <h2 className="text-body-md">
                            <LinkGithub href={gh.pr(r.pr.numero)}>
                              <Mono>PR #{r.pr.numero}</Mono> {r.pr.titulo}
                            </LinkGithub>
                          </h2>
                          <LinkGithub href={gh.rama(r)} className="font-mono text-mono-sm text-text-muted">
                            {r.nombre}
                          </LinkGithub>
                        </>
                      ) : (
                        <>
                          <Icono nombre="fork_right" className="shrink-0 text-[18px] text-text-muted" />
                          <h2 className="font-mono text-mono-sm">
                            <LinkGithub href={gh.rama(r)}>{r.nombre}</LinkGithub>
                          </h2>
                        </>
                      )}
                    </div>
                    {aviso && (
                      <span
                        role="status"
                        className="inline-flex shrink-0 items-center gap-xs rounded-full bg-warning px-sm py-xs text-label-sm text-background"
                      >
                        <Icono nombre="warning" className="text-[14px]" />
                        Toca módulos de {lista(aviso.items)}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-sm">
                    <span className="flex items-center gap-xs">
                      <Avatar miembro={autor} fondo="bg-surface" />
                      <span className="text-label-sm text-text-muted">{autor.nombre}</span>
                    </span>
                    <span className="text-label-sm text-text-muted tabular-nums">
                      · {haceCuanto(r.ultimoCommit, datos.ahora)} · {plural(r.archivos.length, "archivo", "archivos")}
                    </span>
                    {modulosDeArchivos(r.archivos).map((m) => (
                      <span
                        key={m}
                        className="rounded-sm border border-border bg-surface px-sm py-xs font-mono text-mono-sm text-text-muted"
                      >
                        {m}
                      </span>
                    ))}
                  </div>
                  <AccionesFila editor={editor} rama={r.nombre} opciones={opcionesDe(r)} hrefCrear={href(r.nombre)} />
                </article>
              );
            })}
          </section>
          <p className="px-xs text-label-sm text-text-muted">
            Ignorar agrega la rama a <Mono className="text-text-muted">ramas_ignoradas</Mono> en{" "}
            <LinkGithub href={gh.archivo(RUTAS.config)} className="font-mono text-mono-sm">
              {RUTAS.config}
            </LinkGithub>{" "}
            (rama <Mono className="text-text-muted">hub</Mono>
            ).
          </p>
        </div>

        {actual && (
          <PanelCrear
            proyecto={proyecto}
            rama={actual}
            editor={editor}
            activos={activos}
            siguienteId={siguienteId}
            base={base}
            hrefCancelar={href(null)}
          />
        )}
      </div>
    </>
  );
}

function PanelCrear({
  proyecto,
  rama,
  editor,
  activos,
  siguienteId,
  base,
  hrefCancelar,
}: {
  proyecto: Proyecto;
  base: string;
  rama: RamaVinculada;
  editor?: Editor;
  activos: Proyecto["datos"]["items"];
  siguienteId: string;
  hrefCancelar: string;
}) {
  const equipo = proyecto.datos.miembros.map((m) => m.handle);
  const borrador = borradorDesdeRama(rama, equipo, editor?.yo ?? rama.autor);
  const comparten = itemsQueComparten(rama.archivos, activos);
  const modulos = [...new Set(comparten.flatMap((c) => c.modulos))];
  return (
    <aside
      aria-label="Crear ítem desde rama"
      className="col-span-5 flex flex-col gap-md rounded-lg border border-border bg-surface p-md"
    >
      <div className="flex flex-col gap-xs border-b border-border pb-sm">
        <h2 className="font-headline text-headline-md">Crear ítem desde rama</h2>
        <p className="text-label-sm text-text-muted">
          Prellenado con datos de <Mono className="text-text-muted">{rama.nombre}</Mono> · sin IA
        </p>
      </div>

      {comparten.length > 0 && (
        <div className="flex flex-col gap-sm rounded-md border border-l-4 border-border border-l-warning bg-background p-md">
          <div className="flex items-start gap-sm">
            <Icono nombre="warning" className="mt-xs shrink-0 text-[18px] text-warning" />
            <p className="text-label-sm text-pretty text-text">
              Esta rama toca <Mono>{modulos.join(", ")}</Mono>, que ya {comparten.length === 1 ? "está" : "están"} en{" "}
              {comparten.map((c, n) => (
                <span key={c.item.id}>
                  {n > 0 && (n === comparten.length - 1 ? " y " : ", ")}
                  <Link href={`${base}/items/${c.item.id}`} className="hover:underline">
                    <Mono>{c.item.id}</Mono>
                  </Link>{" "}
                  &apos;{c.item.titulo}&apos; ({proyecto.miembro(c.item.owner).nombre})
                </span>
              ))}
              . ¿Es parte de {comparten.length === 1 ? "ese ítem" : "uno de ellos"}?
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-xs">
            {comparten.map((c) => (
              <AsignarSugerido key={c.item.id} editor={editor} rama={rama.nombre} itemId={c.item.id} />
            ))}
          </div>
        </div>
      )}

      <FormCrearDesdeRama
        key={rama.nombre}
        editor={editor}
        equipo={proyecto.datos.miembros.map(({ handle, nombre }) => ({ handle, nombre }))}
        rama={rama.nombre}
        borrador={borrador}
        siguienteId={siguienteId}
        hrefCancelar={hrefCancelar}
      />
    </aside>
  );
}
