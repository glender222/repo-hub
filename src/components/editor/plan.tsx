"use client";

/** Ajustes: cambio de plan con cobro simulado (HU-18) y link de invitación (HU-17). */
import { useState } from "react";
import { elegirPlan, invitar } from "@/app/p/acciones";
import { DIAS_INVITACION, PRECIO_TEAM, type Plan } from "@/domain/planes";
import { BotonCopiar } from "../aviso-cruce";
import { Icono } from "../icono";
import { BOTON_DISCRETO, BOTON_SECUNDARIO } from "../ui";
import { useAccion } from "./accion";
import type { Editor } from "./tipos";

export function CambiarPlan({ editor, plan }: { editor?: Editor; plan: Plan }) {
  const { pendiente, error, correr } = useAccion();
  const [abierto, setAbierto] = useState(false);
  const puede = Boolean(editor?.esOwner);
  const cambiar = (nuevo: Plan) =>
    editor &&
    correr(
      () => elegirPlan(editor.owner, editor.repo, nuevo),
      () => setAbierto(false),
    );
  const alerta = error && (
    <span role="alert" className="text-label-sm text-danger">
      {error}
    </span>
  );

  if (plan === "team") {
    return (
      <div className="flex shrink-0 flex-col items-end gap-xs">
        <button
          type="button"
          disabled={!puede || pendiente}
          onClick={() => cambiar("gratis")}
          className={BOTON_SECUNDARIO}
        >
          Volver al plan Gratis
        </button>
        {alerta}
      </div>
    );
  }
  if (!abierto) {
    return (
      <div className="flex shrink-0 flex-col items-end gap-xs">
        <button type="button" onClick={() => setAbierto(true)} className={BOTON_SECUNDARIO}>
          Ver plan Team
        </button>
        <span className="text-label-sm text-text-muted tabular-nums">{PRECIO_TEAM}</span>
      </div>
    );
  }
  return (
    <div className="flex w-full flex-col gap-md rounded-md border border-border bg-background p-md">
      <div className="flex flex-wrap items-baseline justify-between gap-sm">
        <h3 className="font-headline text-headline-md">Plan Team</h3>
        <span className="text-label-sm text-text-muted tabular-nums">{PRECIO_TEAM}</span>
      </div>
      <ul className="flex flex-col gap-xs text-body-md">
        {["Proyectos sin límite", "Miembros sin límite", "Onboardings con IA sin límite"].map((t) => (
          <li key={t} className="flex items-center gap-sm">
            <Icono nombre="check" className="text-[16px] text-success" />
            {t}
          </li>
        ))}
      </ul>
      <p className="text-label-sm text-text-muted">
        Cobro simulado: es un prototipo, no pedimos tarjeta ni se cobra nada.
        {!puede && " Solo el owner del proyecto puede cambiar el plan."}
      </p>
      <div className="flex flex-wrap items-center gap-sm">
        <button
          type="button"
          disabled={!puede || pendiente}
          onClick={() => cambiar("team")}
          className={BOTON_SECUNDARIO}
        >
          {pendiente ? "Activando…" : "Activar Team (simulado)"}
        </button>
        <button type="button" onClick={() => setAbierto(false)} className={BOTON_DISCRETO}>
          Cerrar
        </button>
        {alerta}
      </div>
    </div>
  );
}

export function Invitar({ editor, lleno }: { editor?: Editor; lleno: boolean }) {
  const { pendiente, error, correr } = useAccion();
  const [link, setLink] = useState<string | null>(null);
  const puede = Boolean(editor?.esOwner) && !lleno;
  return (
    <div className="flex flex-col gap-sm pt-xs">
      <div className="flex flex-wrap items-center gap-md">
        <button
          type="button"
          disabled={!puede || pendiente}
          onClick={() =>
            editor &&
            correr(
              () => invitar(editor.owner, editor.repo),
              (r) => setLink(`${window.location.origin}/invitacion/${r.token}`),
            )
          }
          className={`${BOTON_SECUNDARIO} shrink-0`}
        >
          <Icono nombre="link" className="text-[16px]" />
          {pendiente ? "Creando…" : "Crear link de invitación"}
        </button>
        <p className="text-label-sm text-text-muted">
          {lleno
            ? "El plan Gratis admite 5 miembros y ya están todos. Con el plan Team no hay límite."
            : `Vence en ${DIAS_INVITACION} días y verifica el acceso al repo en GitHub. Un link nuevo reemplaza al anterior.`}
          {editor && !editor.esOwner && " Solo el owner puede invitar."}
        </p>
      </div>
      {link && (
        <div className="flex items-center justify-between gap-md rounded-md border border-border bg-background p-sm">
          <code className="overflow-x-auto font-mono text-mono-sm whitespace-nowrap text-text">{link}</code>
          <BotonCopiar texto={link} etiqueta="Copiar link de invitación" />
        </div>
      )}
      {error && (
        <span role="alert" className="text-label-sm text-danger">
          {error}
        </span>
      )}
    </div>
  );
}
