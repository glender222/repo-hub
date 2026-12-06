"use client";

/** Ajustes: "Mi agente" (HU-13) y la configuración de sincronización. */
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { crearToken, guardarConfig, revocarTokenAgente } from "@/app/p/acciones";
import type { CambiosConfig } from "@/services/ramas";
import { Bloque } from "../copiar";
import { Icono } from "../icono";
import { BOTON_DISCRETO, BOTON_PRIMARIO, BOTON_SECUNDARIO, MensajeError } from "../ui";
import type { Editor } from "./tipos";

export type TokenVista = { id: number; nombre: string; creado: string; ultimoUso: string | null };

/** Comandos listos para copiar, por agente. */
export function configuracionMcp(producto: string, url: string, token: string) {
  if (producto === "Cursor") {
    return JSON.stringify(
      { mcpServers: { "repo-hub": { url, headers: { Authorization: `Bearer ${token}` } } } },
      null,
      2,
    );
  }
  if (producto === "Codex") {
    return `[mcp_servers.repo-hub]\nurl = "${url}"\nhttp_headers = { Authorization = "Bearer ${token}" }`;
  }
  return `claude mcp add repo-hub --transport http ${url} --header "Authorization: Bearer ${token}"`;
}

const DONDE: Record<string, string> = {
  "Claude Code": "Pégalo en la terminal, en la carpeta del repo.",
  Cursor: "Agrégalo a .cursor/mcp.json en el repo.",
  Codex: "Agrégalo a ~/.codex/config.toml.",
  Otro: "Cualquier cliente MCP con transporte HTTP: esta URL y este header.",
};

export function MiAgente({
  editor,
  url,
  tokens,
  productos,
}: {
  editor?: Editor;
  url: string;
  tokens: TokenVista[];
  productos: readonly string[];
}) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [formulario, setFormulario] = useState(tokens.length === 0);
  const [producto, setProducto] = useState(productos[0]!);
  const [nuevo, setNuevo] = useState<{ token: string; producto: string } | null>(null);
  const correr = (f: () => Promise<{ error: string | null; token?: string }>, despues?: (t?: string) => void) => {
    setError(null);
    iniciar(async () => {
      const r = await f();
      if (r.error) setError(r.error);
      else {
        despues?.(r.token);
        router.refresh();
      }
    });
  };

  return (
    <div className="flex flex-col gap-md">
      <p className="text-body-md text-text-muted">
        Conecta Claude Code, Cursor u otro agente al MCP de Repo Hub. El agente actúa con tus permisos y todo queda
        registrado como &apos;via mcp&apos;.
      </p>

      {tokens.map((t) => (
        <div
          key={t.id}
          className="flex flex-wrap items-center justify-between gap-md rounded-md border border-border bg-background p-sm"
        >
          <div className="flex flex-wrap items-center gap-sm">
            <span
              role="status"
              className="inline-flex items-center gap-xs rounded-full bg-agent px-sm py-xs text-label-sm text-on-agent"
            >
              <Icono nombre="smart_toy" className="text-[14px]" />
              <span className="font-mono text-mono-sm">{t.nombre}</span>
            </span>
            <span className="text-label-sm text-text-muted tabular-nums">
              creado {t.creado} · {t.ultimoUso ? `último uso ${t.ultimoUso}` : "sin usar todavía"}
            </span>
          </div>
          <button
            type="button"
            disabled={!editor || pendiente}
            onClick={() => editor && correr(() => revocarTokenAgente(editor.owner, editor.repo, t.id))}
            className="inline-flex items-center justify-center gap-xs rounded-md px-sm py-xs text-label-sm text-danger transition-colors hover:bg-surface-raised focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none disabled:opacity-60"
          >
            Revocar
          </button>
        </div>
      ))}

      {nuevo ? (
        <div className="flex flex-col gap-sm rounded-md border border-l-4 border-border border-l-agent bg-background p-md">
          <p className="flex items-center gap-sm text-body-md text-text">
            <Icono nombre="key" className="text-[18px] text-agent" />
            Copia el token ahora: es la única vez que se muestra.
          </p>
          <Bloque texto={nuevo.token} etiqueta="Copiar token" />
          <p className="text-label-sm text-text-muted">{DONDE[nuevo.producto] ?? DONDE.Otro}</p>
          <Bloque texto={configuracionMcp(nuevo.producto, url, nuevo.token)} etiqueta="Copiar configuración" />
          <div>
            <button type="button" onClick={() => setNuevo(null)} className={BOTON_SECUNDARIO}>
              Listo, ya lo copié
            </button>
          </div>
        </div>
      ) : (
        tokens.length > 0 && (
          <Bloque
            texto={configuracionMcp("Claude Code", url, "rh_••••••••")}
            etiqueta="Copiar comando MCP (sin token)"
          />
        )
      )}

      {formulario && !nuevo ? (
        <form
          className="flex flex-wrap items-end gap-sm"
          onSubmit={(e) => {
            e.preventDefault();
            if (!editor) return;
            correr(
              () => crearToken(editor.owner, editor.repo, producto),
              (token) => {
                if (token) setNuevo({ token, producto });
                setFormulario(false);
              },
            );
          }}
        >
          <div className="flex flex-col gap-xs">
            <label htmlFor="producto-agente" className="text-label-sm text-text-muted">
              Agente
            </label>
            <select
              id="producto-agente"
              value={producto}
              disabled={!editor}
              onChange={(e) => setProducto(e.target.value)}
              className="rounded-md border border-border bg-surface-raised px-sm py-sm text-label-sm text-text focus:border-primary focus:ring-1 focus:ring-primary"
            >
              {productos.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            disabled={!editor || pendiente}
            title={editor ? undefined : "Demo de solo lectura"}
            className={BOTON_SECUNDARIO}
          >
            <Icono nombre="key" className="text-[16px]" />
            {pendiente ? "Creando…" : "Crear token"}
          </button>
          {tokens.length > 0 && (
            <button type="button" onClick={() => setFormulario(false)} className={BOTON_DISCRETO}>
              Cancelar
            </button>
          )}
        </form>
      ) : (
        !nuevo && (
          <div>
            <button type="button" onClick={() => setFormulario(true)} className={BOTON_SECUNDARIO}>
              <Icono nombre="add" className="text-[16px]" />
              Conectar otro agente
            </button>
          </div>
        )
      )}
      <MensajeError error={error} />
    </div>
  );
}

function Chips({
  titulo,
  valores,
  onChange,
  deshabilitado,
}: {
  titulo: string;
  valores: string[];
  onChange: (v: string[]) => void;
  deshabilitado: boolean;
}) {
  const [texto, setTexto] = useState("");
  const agregar = () => {
    const v = texto.trim();
    if (v && !valores.includes(v)) onChange([...valores, v]);
    setTexto("");
  };
  return (
    <div className="flex flex-col gap-xs">
      <span className="text-label-sm text-text-muted">{titulo}</span>
      <div className="flex flex-wrap items-center gap-sm">
        {valores.map((v) => (
          <span
            key={v}
            className="inline-flex items-center gap-xs rounded-sm border border-border bg-surface-raised px-sm py-xs font-mono text-mono-sm text-text"
          >
            {v}
            {!deshabilitado && (
              <button
                type="button"
                aria-label={`Quitar ${v}`}
                onClick={() => onChange(valores.filter((x) => x !== v))}
                className="inline-flex items-center text-text-muted hover:text-text"
              >
                <Icono nombre="close" className="text-[14px]" />
              </button>
            )}
          </span>
        ))}
        {valores.length === 0 && <span className="text-label-sm text-text-muted">Ninguno</span>}
        {!deshabilitado && (
          <input
            aria-label={`Agregar a ${titulo.toLowerCase()}`}
            placeholder="+ agregar"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                agregar();
              }
            }}
            onBlur={agregar}
            className="w-32 rounded-sm border border-dashed border-border bg-background px-sm py-xs font-mono text-mono-sm text-text placeholder:font-label placeholder:text-label-sm focus:border-primary focus:ring-1 focus:ring-primary"
          />
        )}
      </div>
    </div>
  );
}

export function FormConfig({ editor, inicial }: { editor?: Editor; inicial: CambiosConfig }) {
  const router = useRouter();
  const [c, setC] = useState(inicial);
  const [error, setError] = useState<string | null>(null);
  const [guardado, setGuardado] = useState(false);
  const [pendiente, iniciar] = useTransition();
  const puede = Boolean(editor?.esOwner);
  return (
    <form
      className="flex flex-col gap-md"
      onSubmit={(e) => {
        e.preventDefault();
        if (!editor) return;
        setError(null);
        setGuardado(false);
        iniciar(async () => {
          const r = await guardarConfig(editor.owner, editor.repo, c);
          if (r.error) setError(r.error);
          else {
            setGuardado(true);
            router.refresh();
          }
        });
      }}
    >
      <div className="flex flex-col gap-xs">
        <label htmlFor="rama-base" className="text-label-sm text-text-muted">
          Rama base
        </label>
        <input
          id="rama-base"
          required
          value={c.rama_base}
          disabled={!puede}
          aria-describedby="ayuda-rama-base"
          onChange={(e) => setC({ ...c, rama_base: e.target.value })}
          className="w-[20rem] rounded-md border border-border bg-background px-sm py-sm font-mono text-mono-sm text-text focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
        />
        <span id="ayuda-rama-base" className="text-label-sm text-text-muted">
          Las demás ramas se comparan con ella para saber qué archivos tocan.
        </span>
      </div>
      <Chips
        titulo="Ramas ignoradas"
        valores={c.ramas_ignoradas}
        deshabilitado={!puede}
        onChange={(v) => setC({ ...c, ramas_ignoradas: v })}
      />
      <Chips
        titulo="Archivos ignorados"
        valores={c.archivos_ignorados}
        deshabilitado={!puede}
        onChange={(v) => setC({ ...c, archivos_ignorados: v })}
      />
      <div className="flex flex-col gap-xs">
        <label htmlFor="dias-actividad" className="text-label-sm text-text-muted">
          Días de actividad
        </label>
        <input
          id="dias-actividad"
          type="number"
          min={1}
          value={c.dias_actividad}
          disabled={!puede}
          onChange={(e) => setC({ ...c, dias_actividad: Number(e.target.value) })}
          className="w-28 rounded-md border border-border bg-background px-sm py-sm font-mono text-mono-sm text-text tabular-nums focus:border-primary focus:ring-2 focus:ring-primary focus:outline-none"
        />
      </div>
      <footer className="flex flex-wrap items-center justify-between gap-md border-t border-border pt-md">
        <p className="text-label-sm text-text-muted">
          Los cambios se guardan como un commit en <span className="font-mono text-mono-sm">docs/hub/config.yml</span>{" "}
          (rama <span className="font-mono text-mono-sm">hub</span>).
          {editor && !puede && " Solo el owner puede cambiarlos."}
        </p>
        <span className="flex items-center gap-sm">
          <MensajeError error={error} />
          {guardado && !pendiente && (
            <span role="status" className="text-label-sm text-success">
              Guardado
            </span>
          )}
          <button type="submit" disabled={!puede || pendiente} className={BOTON_PRIMARIO}>
            {pendiente ? "Guardando…" : "Guardar cambios"}
          </button>
        </span>
      </footer>
    </form>
  );
}
