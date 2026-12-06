"use client";

/**
 * Modal "Nuevo ítem" (Stitch) y, con los datos cargados, "Editar ítem" (HU-04).
 * El aviso de solapamiento se calcula en vivo con la misma función del dominio.
 */
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition, type KeyboardEvent } from "react";
import { guardarItem } from "@/app/p/acciones";
import { RUTAS } from "@/domain/markdown";
import { normalizarRuta } from "@/domain/rutas";
import type { Item, TipoItem } from "@/domain/schemas";
import { solapamientosPlan } from "@/domain/solapamiento";
import { Icono } from "../icono";
import { BOTON_PRIMARIO, BOTON_SECUNDARIO } from "../ui";
import type { Editor } from "./tipos";

const TIPOS: TipoItem[] = ["feature", "bug", "refactor", "chore"];
const CAMPO =
  "w-full rounded-md border border-border bg-surface-raised px-sm py-sm text-body-md text-text focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none";

type TareaBorrador = { titulo: string; depende_de: string | null };

export function ModalItem({
  editor,
  items,
  siguienteId,
  item,
  boton,
}: {
  editor: Editor;
  /** Ítems del proyecto (para el aviso de solapamiento). */
  items: Item[];
  /** ID que tendría el ítem nuevo (solo informativo; el real se reserva al crear). */
  siguienteId: string;
  /** Si viene, el modal edita este ítem. */
  item?: Item;
  boton: "nuevo" | "editar";
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const [titulo, setTitulo] = useState(item?.titulo ?? "");
  const [tipo, setTipo] = useState<TipoItem>(item?.tipo ?? "feature");
  const [owner, setOwner] = useState(item?.owner ?? editor.yo);
  const [modulos, setModulos] = useState<string[]>(item?.modulos ?? []);
  const [modulo, setModulo] = useState("");
  const [descripcion, setDescripcion] = useState(item?.descripcion ?? "");
  const [tareas, setTareas] = useState<TareaBorrador[]>([]);

  const avisos = useMemo(() => solapamientosPlan(modulos, items, item?.id), [modulos, items, item?.id]);
  const nombre = (h: string) => editor.equipo.find((m) => m.handle === h)?.nombre ?? h;
  const id = item?.id ?? siguienteId;

  function abrir() {
    setError(null);
    dialogo.current?.showModal();
  }
  function cerrar() {
    dialogo.current?.close();
  }

  function agregarModulo() {
    const m = normalizarRuta(modulo);
    if (m && !modulos.includes(m)) setModulos([...modulos, m]);
    setModulo("");
  }
  function teclaModulo(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      agregarModulo();
    } else if (e.key === "Backspace" && !modulo && modulos.length) {
      setModulos(modulos.slice(0, -1));
    }
  }

  function guardar() {
    const pendienteModulo = normalizarRuta(modulo);
    const todos = pendienteModulo && !modulos.includes(pendienteModulo) ? [...modulos, pendienteModulo] : modulos;
    setError(null);
    iniciar(async () => {
      const r = await guardarItem(editor.owner, editor.repo, item?.id ?? null, {
        titulo,
        tipo,
        owner,
        modulos: todos,
        descripcion,
        tareas,
      });
      if (r.error) {
        setError(r.error);
        return;
      }
      cerrar();
      if (!item && r.id) router.push(`/p/${editor.owner}/${editor.repo}/items/${r.id}`);
      else router.refresh();
    });
  }

  return (
    <>
      <button type="button" onClick={abrir} className={BOTON_PRIMARIO}>
        <Icono nombre={boton === "nuevo" ? "add" : "edit"} className="text-[16px]" />
        {boton === "nuevo" ? "Nuevo ítem" : "Editar ítem"}
      </button>

      <dialog
        ref={dialogo}
        aria-labelledby="modal-item-titulo"
        className="m-auto w-full max-w-2xl rounded-lg border border-border bg-surface p-lg text-text backdrop:bg-background/80"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            guardar();
          }}
          className="flex flex-col gap-md"
        >
          <div className="flex items-center justify-between gap-md border-b border-border pb-sm">
            <h2 id="modal-item-titulo" className="font-headline text-headline-md">
              {item ? `Editar ${item.id}` : "Nuevo ítem"}
            </h2>
            <button
              type="button"
              onClick={cerrar}
              aria-label="Cerrar diálogo"
              className="inline-flex items-center justify-center rounded-md border border-border bg-surface-raised p-xs text-text-muted hover:text-text"
            >
              <Icono nombre="close" className="text-[18px]" />
            </button>
          </div>

          <div className="flex flex-col gap-xs">
            <label htmlFor="item-titulo" className="text-label-sm text-text-muted">
              Título
            </label>
            <input
              id="item-titulo"
              required
              autoFocus
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              className={CAMPO}
            />
          </div>

          <div className="grid grid-cols-12 items-end gap-md">
            <div className="col-span-8 flex flex-col gap-xs">
              <span className="text-label-sm text-text-muted">Tipo</span>
              <div
                role="group"
                aria-label="Tipo de ítem"
                className="grid grid-cols-4 gap-xs rounded-md border border-border bg-background p-xs"
              >
                {TIPOS.map((t) => (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={tipo === t}
                    onClick={() => setTipo(t)}
                    className={`rounded-sm py-xs text-label-sm transition-colors ${
                      tipo === t
                        ? "border border-border bg-surface-raised text-text"
                        : "text-text-muted hover:text-text"
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
            <div className="col-span-4 flex flex-col gap-xs">
              <label htmlFor="item-owner" className="text-label-sm text-text-muted">
                Dueño
              </label>
              <select id="item-owner" value={owner} onChange={(e) => setOwner(e.target.value)} className={CAMPO}>
                {editor.equipo.map((m) => (
                  <option key={m.handle} value={m.handle}>
                    {m.nombre}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-col gap-xs">
            <label htmlFor="item-modulo" className="text-label-sm text-text-muted">
              Módulos
            </label>
            <div className="flex flex-wrap items-center gap-xs rounded-md border border-border bg-surface-raised p-sm">
              {modulos.map((m) => (
                <span
                  key={m}
                  className="inline-flex items-center gap-xs rounded-sm border border-border bg-surface px-sm py-xs font-mono text-mono-sm"
                >
                  {m}
                  <button
                    type="button"
                    aria-label={`Quitar ${m}`}
                    onClick={() => setModulos(modulos.filter((x) => x !== m))}
                    className="inline-flex items-center text-text-muted hover:text-text"
                  >
                    <Icono nombre="close" className="text-[14px]" />
                  </button>
                </span>
              ))}
              <input
                id="item-modulo"
                value={modulo}
                onChange={(e) => setModulo(e.target.value)}
                onKeyDown={teclaModulo}
                onBlur={agregarModulo}
                placeholder="Agregar carpeta del repo…"
                className="min-w-40 flex-1 border-0 bg-transparent p-xs font-mono text-mono-sm text-text placeholder:text-text-muted focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-col gap-xs">
            <label htmlFor="item-descripcion" className="text-label-sm text-text-muted">
              Descripción
            </label>
            <textarea
              id="item-descripcion"
              rows={2}
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              className={CAMPO}
            />
          </div>

          {!item && (
            <div className="flex flex-col gap-xs">
              <div className="flex items-center justify-between">
                <span className="text-label-sm text-text-muted">Tareas</span>
                <button
                  type="button"
                  onClick={() => setTareas([...tareas, { titulo: "", depende_de: null }])}
                  className="rounded-sm text-label-sm hover:underline"
                >
                  + Agregar tarea
                </button>
              </div>
              <div className="flex flex-col gap-xs">
                {tareas.map((t, n) => (
                  <div
                    key={n}
                    className="flex items-center gap-sm rounded-md border border-border bg-background px-sm py-xs"
                  >
                    <span className="shrink-0 font-mono text-mono-sm text-text-muted">T{n + 1}</span>
                    <input
                      aria-label={`Título de T${n + 1}`}
                      value={t.titulo}
                      onChange={(e) =>
                        setTareas(tareas.map((x, i) => (i === n ? { ...x, titulo: e.target.value } : x)))
                      }
                      className="min-w-0 flex-1 border-0 bg-transparent p-xs text-body-md focus:outline-none"
                    />
                    <select
                      aria-label={`Dependencia de T${n + 1}`}
                      value={t.depende_de ?? ""}
                      onChange={(e) =>
                        setTareas(tareas.map((x, i) => (i === n ? { ...x, depende_de: e.target.value || null } : x)))
                      }
                      className="shrink-0 rounded-sm border border-border bg-surface-raised px-xs py-xs text-label-sm text-text-muted"
                    >
                      <option value="">sin dependencia</option>
                      {tareas.slice(0, n).map((_, i) => (
                        <option key={i} value={`T${i + 1}`}>
                          depende de T{i + 1}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      aria-label={`Quitar T${n + 1}`}
                      onClick={() =>
                        setTareas(
                          tareas
                            .filter((_, i) => i !== n)
                            // Las dependencias se renumeran o se sueltan al quitar una tarea.
                            .map((x) => {
                              if (!x.depende_de) return x;
                              const d = Number(x.depende_de.slice(1)) - 1;
                              if (d === n) return { ...x, depende_de: null };
                              return d > n ? { ...x, depende_de: `T${d}` } : x;
                            }),
                        )
                      }
                      className="text-text-muted hover:text-text"
                    >
                      <Icono nombre="close" className="text-[14px]" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {avisos.length > 0 && (
            <div className="flex items-start gap-sm rounded-md border border-l-4 border-border border-l-warning bg-background p-md">
              <Icono nombre="warning" className="mt-xs shrink-0 text-[18px] text-warning" />
              <p className="text-label-sm text-pretty">
                {avisos.map((a, i) => {
                  const otro = items.find((x) => x.id === a.item_afectado)!;
                  return (
                    <span key={a.item_afectado}>
                      {i > 0 && (i === avisos.length - 1 ? " y " : ", ")}
                      <span className="font-mono text-mono-sm">{a.modulos.join(", ")}</span> ya está en{" "}
                      <span className="font-mono text-mono-sm">{otro.id}</span> &apos;{otro.titulo}&apos; (
                      {nombre(otro.owner)})
                    </span>
                  );
                })}
                . Si {item ? "guardas" : "creas"} el ítem, este solapamiento queda aceptado y no generará alertas entre
                ellos.
              </p>
            </div>
          )}

          {error && (
            <p
              role="alert"
              className="rounded-md border border-danger/40 bg-danger/10 px-md py-sm text-body-md text-danger"
            >
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-md border-t border-border pt-sm">
            <p className="text-label-sm text-text-muted">
              Se escribirá en <span className="font-mono text-mono-sm text-text">{RUTAS.item(id)}</span> · rama{" "}
              <span className="font-mono text-mono-sm text-text">hub</span>
            </p>
            <div className="flex shrink-0 items-center gap-sm">
              <button type="button" onClick={cerrar} className={BOTON_SECUNDARIO}>
                Cancelar
              </button>
              <button
                type="submit"
                disabled={pendiente || !titulo.trim() || (modulos.length === 0 && !modulo.trim())}
                className={BOTON_PRIMARIO}
              >
                {pendiente && <Icono nombre="progress_activity" className="animate-spin text-[16px]" />}
                {item ? "Guardar cambios" : `Crear ${id}`}
              </button>
            </div>
          </div>
        </form>
      </dialog>
    </>
  );
}
