"use client";

/** Controles de la bandeja Sin vincular (HU-11): asignar, crear desde la rama e ignorar. */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { asignarRama, crearDesdeRama, ignorarRama } from "@/app/p/acciones";
import { TIPOS_ITEM, type TipoItem } from "@/domain/schemas";
import type { Borrador } from "@/domain/sin-vincular";
import { Icono } from "../icono";
import { BOTON_PRIMARIO, BOTON_SECUNDARIO } from "../ui";
import type { Editor } from "./tipos";

const CHICO_SECUNDARIO =
  "inline-flex items-center justify-center rounded-md border border-border bg-surface-raised px-sm py-xs text-label-sm text-text transition-colors hover:bg-surface focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60";

export type OpcionItem = { id: string; titulo: string };

function Error({ error }: { error: string | null }) {
  return error ? (
    <span role="alert" className="text-label-sm text-danger">
      {error}
    </span>
  ) : null;
}

/** Fila: "Asignar a…", "Crear ítem" e "Ignorar". Sin editor (la demo) quedan deshabilitados. */
export function AccionesFila({
  editor,
  rama,
  opciones,
  hrefCrear,
}: {
  editor?: Editor;
  rama: string;
  opciones: OpcionItem[];
  hrefCrear: string;
}) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const correr = (f: () => Promise<{ error: string | null }>) => {
    setError(null);
    iniciar(async () => {
      const r = await f();
      if (r.error) setError(r.error);
      else router.refresh();
    });
  };
  const deshabilitado = !editor || pendiente;
  return (
    <div className="flex flex-wrap items-center justify-end gap-xs border-t border-border pt-xs">
      <Error error={error} />
      <select
        aria-label={`Asignar ${rama} a un ítem`}
        disabled={deshabilitado}
        value=""
        onChange={(e) => {
          const id = e.target.value;
          if (editor && id) correr(() => asignarRama(editor.owner, editor.repo, rama, id));
        }}
        className="rounded-md border border-border bg-surface-raised px-sm py-xs text-label-sm text-text focus:border-primary focus:ring-1 focus:ring-primary disabled:opacity-60"
      >
        <option value="">{pendiente ? "Guardando…" : "Asignar a…"}</option>
        {opciones.map((o) => (
          <option key={o.id} value={o.id}>
            {o.id} · {o.titulo}
          </option>
        ))}
      </select>
      {editor ? (
        <Link href={hrefCrear} scroll={false} className={CHICO_SECUNDARIO}>
          Crear ítem
        </Link>
      ) : (
        <button type="button" disabled className={CHICO_SECUNDARIO}>
          Crear ítem
        </button>
      )}
      <button
        type="button"
        disabled={deshabilitado}
        title="Agrega la rama a ramas_ignoradas en docs/hub/config.yml"
        onClick={() => editor && correr(() => ignorarRama(editor.owner, editor.repo, rama))}
        className={`${CHICO_SECUNDARIO} text-text-muted hover:text-text`}
      >
        Ignorar
      </button>
    </div>
  );
}

/** Botones "Asignar a PAY-N" del recuadro de sugerencias. */
export function AsignarSugerido({ editor, rama, itemId }: { editor?: Editor; rama: string; itemId: string }) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        disabled={!editor || pendiente}
        onClick={() =>
          editor &&
          iniciar(async () => {
            const r = await asignarRama(editor.owner, editor.repo, rama, itemId);
            if (r.error) setError(r.error);
            else router.push(`/p/${editor.owner}/${editor.repo}/sin-vincular`);
          })
        }
        className={CHICO_SECUNDARIO}
      >
        {pendiente ? "Asignando…" : `Asignar a ${itemId}`}
      </button>
      <Error error={error} />
    </>
  );
}

/** Formulario "Crear ítem desde rama", prellenado con el borrador. */
export function FormCrearDesdeRama({
  editor,
  rama,
  borrador,
  siguienteId,
  hrefCancelar,
  equipo,
}: {
  editor?: Editor;
  /** Para el selector de dueño (en la demo no hay editor). */
  equipo: { handle: string; nombre: string }[];
  rama: string;
  borrador: Borrador;
  siguienteId: string;
  hrefCancelar: string;
}) {
  const router = useRouter();
  const [titulo, setTitulo] = useState(borrador.titulo);
  const [tipo, setTipo] = useState<TipoItem>(borrador.tipo);
  const [modulos, setModulos] = useState(borrador.modulos);
  const [nuevoModulo, setNuevoModulo] = useState("");
  const [owner, setOwner] = useState(borrador.owner);
  const [tareas, setTareas] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();
  const sinEditor = !editor;

  const agregarModulo = () => {
    const m = nuevoModulo.trim().replace(/^\.\//, "").replace(/\/+$/, "");
    if (m && !modulos.includes(m)) setModulos([...modulos, m]);
    setNuevoModulo("");
  };

  return (
    <form
      className="flex flex-col gap-md"
      onSubmit={(e) => {
        e.preventDefault();
        if (!editor) return;
        setError(null);
        iniciar(async () => {
          const r = await crearDesdeRama(editor.owner, editor.repo, rama, {
            titulo,
            tipo,
            owner,
            modulos,
            tareas: tareas.map((t) => ({ titulo: t, depende_de: null })),
          });
          if (r.error) setError(r.error);
          else router.push(`/p/${editor.owner}/${editor.repo}/items/${r.id}`);
        });
      }}
    >
      <div className="flex flex-col gap-xs">
        <label htmlFor="titulo-desde-rama" className="text-label-sm text-text-muted">
          Título
        </label>
        <input
          id="titulo-desde-rama"
          value={titulo}
          disabled={sinEditor}
          onChange={(e) => setTitulo(e.target.value)}
          className="w-full rounded-md border border-border bg-surface-raised px-sm py-sm text-body-md text-text focus:border-primary focus:ring-1 focus:ring-primary"
        />
      </div>

      <div className="flex flex-col gap-xs">
        <div className="flex items-center justify-between gap-sm">
          <span className="text-label-sm text-text-muted">Tipo</span>
          {borrador.prefijo && (
            <span className="text-label-sm text-text-muted">
              por el prefijo <span className="font-mono text-mono-sm">{borrador.prefijo}</span>
            </span>
          )}
        </div>
        <div
          role="group"
          aria-label="Tipo de ítem"
          className="grid grid-cols-4 gap-xs rounded-md border border-border bg-background p-xs"
        >
          {TIPOS_ITEM.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={tipo === t}
              disabled={sinEditor}
              onClick={() => setTipo(t)}
              className={`rounded-sm py-xs text-label-sm transition-colors ${
                tipo === t ? "border border-border bg-surface-raised text-text" : "text-text-muted hover:text-text"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-md">
        <div className="flex flex-col gap-xs">
          <span className="text-label-sm text-text-muted">Módulos</span>
          <div className="flex flex-wrap items-center gap-xs">
            {modulos.map((m) => (
              <span
                key={m}
                className="inline-flex items-center gap-xs rounded-sm border border-border bg-surface-raised px-sm py-xs font-mono text-mono-sm text-text"
              >
                {m}
                {!sinEditor && (
                  <button
                    type="button"
                    aria-label={`Quitar ${m}`}
                    onClick={() => setModulos(modulos.filter((x) => x !== m))}
                    className="text-text-muted hover:text-text"
                  >
                    <Icono nombre="close" className="text-[14px]" />
                  </button>
                )}
              </span>
            ))}
            {!sinEditor && (
              <input
                aria-label="Agregar módulo"
                placeholder="src/…"
                value={nuevoModulo}
                onChange={(e) => setNuevoModulo(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    agregarModulo();
                  }
                }}
                onBlur={agregarModulo}
                className="w-24 rounded-sm border border-border bg-background px-sm py-xs font-mono text-mono-sm text-text focus:border-primary focus:ring-1 focus:ring-primary"
              />
            )}
          </div>
        </div>
        <div className="flex flex-col gap-xs">
          <label htmlFor="dueno-desde-rama" className="text-label-sm text-text-muted">
            Dueño
          </label>
          <select
            id="dueno-desde-rama"
            value={owner}
            disabled={sinEditor}
            onChange={(e) => setOwner(e.target.value)}
            className="rounded-md border border-border bg-surface-raised px-sm py-xs text-label-sm text-text focus:border-primary focus:ring-1 focus:ring-primary"
          >
            {equipo.map((m) => (
              <option key={m.handle} value={m.handle}>
                {m.nombre}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex flex-col gap-xs">
        <div className="flex items-center justify-between">
          <span className="text-label-sm text-text-muted">Tareas</span>
          <button
            type="button"
            disabled={sinEditor}
            onClick={() => setTareas([...tareas, ""])}
            className="rounded-sm text-label-sm text-text hover:underline focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none disabled:opacity-60"
          >
            + Agregar tarea
          </button>
        </div>
        {tareas.length === 0 ? (
          <div className="rounded-md border border-dashed border-border bg-background px-md py-sm">
            <span className="text-label-sm text-text-muted">Sin tareas</span>
          </div>
        ) : (
          tareas.map((t, i) => (
            <div key={i} className="flex items-center gap-xs">
              <span className="w-6 font-mono text-mono-sm text-text-muted">T{i + 1}</span>
              <input
                aria-label={`Tarea T${i + 1}`}
                value={t}
                autoFocus={i === tareas.length - 1 && t === ""}
                onChange={(e) => setTareas(tareas.map((x, j) => (j === i ? e.target.value : x)))}
                className="flex-1 rounded-md border border-border bg-surface-raised px-sm py-xs text-body-md text-text focus:border-primary focus:ring-1 focus:ring-primary"
              />
              <button
                type="button"
                aria-label={`Quitar T${i + 1}`}
                onClick={() => setTareas(tareas.filter((_, j) => j !== i))}
                className="text-text-muted hover:text-text"
              >
                <Icono nombre="close" className="text-[16px]" />
              </button>
            </div>
          ))
        )}
      </div>

      <Error error={error} />
      <div className="flex items-center justify-end gap-sm border-t border-border pt-sm">
        <Link href={hrefCancelar} scroll={false} className={BOTON_SECUNDARIO}>
          Cancelar
        </Link>
        <button
          type="submit"
          disabled={sinEditor || pendiente || !titulo.trim() || modulos.length === 0}
          title={sinEditor ? "Demo de solo lectura" : undefined}
          className={BOTON_PRIMARIO}
        >
          {pendiente ? "Creando…" : `Crear ítem ${siguienteId}`}
        </button>
      </div>
    </form>
  );
}
