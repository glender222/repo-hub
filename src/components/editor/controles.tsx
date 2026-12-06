"use client";

/** Controles de tareas y decisiones del detalle (HU-05, HU-06). */
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  accionTarea,
  cambiarEstadoItem,
  nuevaDecision,
  nuevaTarea,
  sincronizarProyecto,
  type Resultado,
} from "@/app/p/acciones";
import { Icono } from "../icono";
import { BOTON_DISCRETO, BOTON_SECUNDARIO } from "../ui";
import type { Editor } from "./tipos";

function useAccion() {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const correr = (f: () => Promise<Resultado>, despues?: (r: Resultado) => void) => {
    setError(null);
    iniciar(async () => {
      const r = await f();
      if (r.error) setError(r.error);
      else {
        despues?.(r);
        router.refresh();
      }
    });
  };
  return { pendiente, error, correr };
}

function MensajeError({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <span role="alert" className="text-label-sm text-danger">
      {error}
    </span>
  );
}

/** Checkbox de la tarea: marca o desmarca "hecha". */
export function CheckTarea({
  editor,
  itemId,
  taskId,
  hecha,
  bloqueada,
}: {
  editor: Editor;
  itemId: string;
  taskId: string;
  hecha: boolean;
  bloqueada: boolean;
}) {
  const { pendiente, error, correr } = useAccion();
  return (
    <>
      <button
        type="button"
        role="checkbox"
        aria-checked={hecha}
        aria-label={`${taskId} ${hecha ? "hecha" : "pendiente"}`}
        disabled={pendiente || (bloqueada && !hecha)}
        title={bloqueada && !hecha ? "Está bloqueada por su dependencia" : hecha ? "Reabrir" : "Marcar como hecha"}
        onClick={() =>
          correr(() => accionTarea(editor.owner, editor.repo, hecha ? "pendiente" : "hecha", itemId, taskId))
        }
        className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors disabled:cursor-not-allowed ${
          hecha
            ? "border-success bg-success text-background"
            : bloqueada
              ? "border-border"
              : "border-text-muted hover:border-success"
        } ${pendiente ? "animate-pulse" : ""}`}
      >
        {hecha && <Icono nombre="check" className="text-[12px]" />}
      </button>
      <MensajeError error={error} />
    </>
  );
}

/** Tomar (si está libre) o Liberar (si es mía o soy owner del proyecto). */
export function BotonTarea({
  editor,
  itemId,
  taskId,
  op,
  bloqueadaPor,
}: {
  editor: Editor;
  itemId: string;
  taskId: string;
  op: "tomar" | "liberar";
  bloqueadaPor?: string | null;
}) {
  const { pendiente, error, correr } = useAccion();
  const bloqueada = op === "tomar" && Boolean(bloqueadaPor);
  return (
    <span className="flex shrink-0 items-center gap-sm">
      <MensajeError error={error} />
      <button
        type="button"
        disabled={pendiente || bloqueada}
        title={bloqueada ? `Bloqueada por ${bloqueadaPor}` : undefined}
        onClick={() => correr(() => accionTarea(editor.owner, editor.repo, op, itemId, taskId))}
        className={`inline-flex items-center justify-center gap-xs rounded-md px-md py-xs text-label-sm ${
          bloqueada
            ? "cursor-not-allowed bg-transparent text-text-muted"
            : op === "tomar"
              ? "border border-border bg-surface text-text hover:bg-surface-raised"
              : "text-text-muted hover:text-text"
        }`}
      >
        {pendiente && <Icono nombre="progress_activity" className="animate-spin text-[14px]" />}
        {op === "tomar" ? "Tomar" : "Liberar"}
      </button>
    </span>
  );
}

export function NuevaTarea({
  editor,
  itemId,
  tareas,
}: {
  editor: Editor;
  itemId: string;
  tareas: { id: string; titulo: string }[];
}) {
  const { pendiente, error, correr } = useAccion();
  const [abierto, setAbierto] = useState(false);
  const [titulo, setTitulo] = useState("");
  const [depende, setDepende] = useState("");
  if (!abierto) {
    return (
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className="self-start text-label-sm text-text-muted hover:text-text"
      >
        + Agregar tarea
      </button>
    );
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        correr(
          () => nuevaTarea(editor.owner, editor.repo, itemId, titulo, depende || null),
          () => {
            setTitulo("");
            setDepende("");
            setAbierto(false);
          },
        );
      }}
      className="flex flex-wrap items-center gap-sm rounded-md border border-dashed border-border px-md py-sm"
    >
      <input
        autoFocus
        required
        aria-label="Título de la tarea nueva"
        placeholder="Título de la tarea"
        value={titulo}
        onChange={(e) => setTitulo(e.target.value)}
        className="min-w-48 flex-1 rounded-md border border-border bg-background px-sm py-xs text-body-md focus:border-primary focus:outline-none"
      />
      <select
        aria-label="Dependencia"
        value={depende}
        onChange={(e) => setDepende(e.target.value)}
        className="rounded-md border border-border bg-background px-sm py-xs text-label-sm text-text-muted"
      >
        <option value="">sin dependencia</option>
        {tareas.map((t) => (
          <option key={t.id} value={t.id}>
            depende de {t.id}
          </option>
        ))}
      </select>
      <button type="submit" disabled={pendiente || !titulo.trim()} className={BOTON_SECUNDARIO}>
        Agregar
      </button>
      <button type="button" onClick={() => setAbierto(false)} className={BOTON_DISCRETO}>
        Cancelar
      </button>
      <MensajeError error={error} />
    </form>
  );
}

export function NuevaDecisionForm({ editor, itemId }: { editor: Editor; itemId: string }) {
  const { pendiente, error, correr } = useAccion();
  const [abierto, setAbierto] = useState(false);
  const [d, setD] = useState({ titulo: "", contexto: "", decision: "" });
  if (!abierto) {
    return (
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className="self-start text-label-sm text-text-muted hover:text-text"
      >
        + Registrar decisión
      </button>
    );
  }
  const campo =
    "w-full rounded-md border border-border bg-background px-sm py-xs text-body-md focus:border-primary focus:outline-none";
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        correr(
          () => nuevaDecision(editor.owner, editor.repo, itemId, d),
          () => {
            setD({ titulo: "", contexto: "", decision: "" });
            setAbierto(false);
          },
        );
      }}
      className="flex flex-col gap-sm rounded-md border border-dashed border-border p-md"
    >
      <input
        autoFocus
        required
        aria-label="Título de la decisión"
        placeholder="Qué se decidió (título)"
        value={d.titulo}
        onChange={(e) => setD({ ...d, titulo: e.target.value })}
        className={campo}
      />
      <textarea
        required
        rows={2}
        aria-label="Contexto"
        placeholder="Contexto: qué problema había"
        value={d.contexto}
        onChange={(e) => setD({ ...d, contexto: e.target.value })}
        className={campo}
      />
      <textarea
        required
        rows={2}
        aria-label="Decisión"
        placeholder="Decisión: qué se hace y por qué"
        value={d.decision}
        onChange={(e) => setD({ ...d, decision: e.target.value })}
        className={campo}
      />
      <div className="flex items-center gap-sm">
        <button type="submit" disabled={pendiente} className={BOTON_SECUNDARIO}>
          Registrar
        </button>
        <button type="button" onClick={() => setAbierto(false)} className={BOTON_DISCRETO}>
          Cancelar
        </button>
        <MensajeError error={error} />
      </div>
    </form>
  );
}

/** Cancelar ítem en dos pasos (sin diálogos del navegador). */
export function CancelarItem({ editor, itemId }: { editor: Editor; itemId: string }) {
  const { pendiente, error, correr } = useAccion();
  const [confirmando, setConfirmando] = useState(false);
  if (!confirmando) {
    return (
      <button type="button" onClick={() => setConfirmando(true)} className={BOTON_SECUNDARIO}>
        Cancelar ítem
      </button>
    );
  }
  return (
    <span className="flex items-center gap-sm">
      <MensajeError error={error} />
      <span className="text-label-sm text-text-muted">¿Cancelar {itemId}?</span>
      <button
        type="button"
        disabled={pendiente}
        onClick={() => correr(() => cambiarEstadoItem(editor.owner, editor.repo, itemId, "cancelada"))}
        className="inline-flex items-center justify-center rounded-md border border-danger/50 px-md py-sm text-label-sm text-danger hover:bg-danger/10"
      >
        Sí, cancelar
      </button>
      <button type="button" onClick={() => setConfirmando(false)} className={BOTON_SECUNDARIO}>
        No
      </button>
    </span>
  );
}

/** Mover el ítem de estado (propuesta → en curso → en review → hecha). */
export function SelectorEstado({ editor, itemId, estado }: { editor: Editor; itemId: string; estado: string }) {
  const { pendiente, error, correr } = useAccion();
  return (
    <span className="flex items-center gap-sm">
      <MensajeError error={error} />
      <select
        aria-label="Estado del ítem"
        value={estado}
        disabled={pendiente}
        onChange={(e) => {
          const nuevo = e.target.value;
          correr(() => cambiarEstadoItem(editor.owner, editor.repo, itemId, nuevo));
        }}
        className="rounded-md border border-border bg-surface-raised px-sm py-xs text-label-sm"
      >
        <option value="propuesta">Propuesta</option>
        <option value="en_curso">En curso</option>
        <option value="en_review">En review</option>
        <option value="hecha">Hecha</option>
        {estado === "cancelada" && <option value="cancelada">Cancelada</option>}
      </select>
    </span>
  );
}

/** HU-08: relee la rama hub y las ramas/PRs del repo. */
export function BotonSincronizar({ editor }: { editor: Editor }) {
  const { pendiente, error, correr } = useAccion();
  const [hecho, setHecho] = useState<string | null>(null);
  return (
    <span className="flex items-center gap-sm">
      <MensajeError error={error} />
      {hecho && !pendiente && (
        <span role="status" className="text-label-sm text-text-muted">
          {hecho}
        </span>
      )}
      <button
        type="button"
        disabled={pendiente}
        onClick={() => {
          setHecho(null);
          correr(
            () => sincronizarProyecto(editor.owner, editor.repo),
            (r) => setHecho(r.avisos?.[0] ?? null),
          );
        }}
        className={BOTON_SECUNDARIO}
      >
        <Icono nombre="sync" className={`text-[16px] ${pendiente ? "animate-spin" : ""}`} />
        {pendiente ? "Sincronizando…" : "Sincronizar"}
      </button>
    </span>
  );
}
