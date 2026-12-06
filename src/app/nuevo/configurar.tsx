"use client";

/** Lo que sigue a elegir o nombrar un repo: clave, rama base, qué va a pasar, plan y el botón. */
import Link from "next/link";
import type { ReactNode } from "react";
import { Icono } from "@/components/icono";
import { AlertaError, BOTON_PRIMARIO, BOTON_SECUNDARIO, TextoRepo } from "@/components/ui";
import { claveSugerida, esClaveValida } from "@/domain/clave";
import type { Paso } from "@/domain/conexion";
import { PRECIO_TEAM } from "@/domain/planes";
import { CAMPO, Campo, FORMULARIO, Seccion } from "./partes";

export function Configurar({
  accion,
  enviando,
  error,
  continuar,
  nombre,
  clave: escrita,
  escribirClave,
  hub,
  base,
  pasos,
  plan,
  hayProyectos,
  children,
}: {
  accion: (form: FormData) => void;
  enviando: boolean;
  error: string | null;
  /** Repo que ya existe y se puede conectar en vez de crear otro. */
  continuar?: string | null;
  nombre: string;
  /** Lo que se escribió. Hasta entonces se sugiere una a partir del nombre del repo. */
  clave: string | undefined;
  escribirClave: (clave: string) => void;
  /** Clave y rama base de la rama hub que ya tiene el repo. No se eligen. */
  hub?: { clave: string; ramaBase: string } | null;
  /** La rama base y las que pueden serlo, con la principal primero. Un repo vacío no tiene ninguna. */
  base?: { ramas: string[]; elegida: string; elegir: (rama: string) => void };
  pasos: Paso[];
  /** Con `sinCupo`, el proyecto Gratis ya está usado y este tiene que ser Team (HU-18). */
  plan: { sinCupo: boolean; team: boolean; elegirTeam: (si: boolean) => void };
  hayProyectos: boolean;
  /** Campos ocultos del formulario. */
  children?: ReactNode;
}) {
  const clave = escrita ?? claveSugerida(nombre);
  const claveValida = Boolean(hub) || esClaveValida(clave);
  return (
    <form
      id={FORMULARIO}
      action={accion}
      // React limpia el formulario después de cada intento: si falló, se conserva lo elegido.
      onReset={(e) => e.preventDefault()}
      className="flex flex-col gap-lg"
    >
      {children}
      <Seccion titulo="Configuración">
        {hub ? (
          <p className="text-body-md text-text-muted">
            <TextoRepo>{`La clave \`${hub.clave}\` y la rama base \`${hub.ramaBase}\` son las de la rama \`hub\` que ya tiene.`}</TextoRepo>
          </p>
        ) : (
          <div className="flex flex-wrap gap-md">
            <Campo
              etiqueta="Clave de IDs"
              ayuda={
                claveValida ? (
                  <TextoRepo>{`Los ítems serán \`${clave}-1\`, \`${clave}-2\`…`}</TextoRepo>
                ) : (
                  "Mayúsculas, empieza con letra, de 2 a 10 caracteres."
                )
              }
            >
              {(atributos) => (
                <input
                  {...atributos}
                  name="clave"
                  required
                  maxLength={10}
                  value={clave}
                  aria-invalid={!claveValida}
                  onChange={(e) => escribirClave(e.target.value.toUpperCase())}
                  className={`${CAMPO} w-32 uppercase`}
                />
              )}
            </Campo>
            {base && base.ramas.length > 0 && (
              <Campo etiqueta="Rama base" ayuda="Las demás ramas se comparan con ella.">
                {(atributos) => (
                  <select
                    {...atributos}
                    name="rama_base"
                    value={base.elegida}
                    onChange={(e) => base.elegir(e.target.value)}
                    className={`${CAMPO} max-w-full`}
                  >
                    {base.ramas.map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </select>
                )}
              </Campo>
            )}
          </div>
        )}
      </Seccion>

      <Seccion titulo="Qué va a pasar">
        <ol className="flex flex-col gap-sm">
          {pasos.map((p, i) => (
            <li key={p.icono} className="flex items-start gap-sm text-body-md">
              <span className="font-mono text-mono-sm leading-[21px] text-text-muted tabular-nums">{i + 1}.</span>
              <Icono nombre={p.icono} className="shrink-0 text-[18px] leading-[21px] text-text-muted" />
              <p>
                <TextoRepo>{p.texto}</TextoRepo>
              </p>
            </li>
          ))}
        </ol>
      </Seccion>

      {plan.sinCupo && (
        <section
          aria-labelledby="t-plan"
          className="flex flex-col gap-sm rounded-lg border border-l-4 border-border border-l-warning bg-surface p-md"
        >
          <h2 id="t-plan" className="font-headline text-headline-md">
            Llegaste al límite del plan Gratis
          </h2>
          <p className="text-body-md text-text-muted">
            El plan Gratis incluye 1 proyecto por owner y ya tienes uno. Este puede ir con el plan Team ({PRECIO_TEAM}),
            sin límite de proyectos, miembros ni onboardings.
          </p>
          <label className="flex items-center gap-sm text-body-md">
            <input
              type="checkbox"
              name="plan"
              value="team"
              checked={plan.team}
              onChange={(e) => plan.elegirTeam(e.target.checked)}
              className="accent-primary"
            />
            Crear con el plan Team (cobro simulado: no se cobra nada)
          </label>
        </section>
      )}

      {error && <AlertaError>{error}</AlertaError>}

      <footer className="flex items-center justify-end gap-md pt-xs">
        {hayProyectos && (
          <Link href="/" className={BOTON_SECUNDARIO}>
            Cancelar
          </Link>
        )}
        {continuar && (
          <Link href={`/nuevo?repo=${continuar}`} className={BOTON_SECUNDARIO}>
            Conectar ese repo
          </Link>
        )}
        <button
          type="submit"
          disabled={!claveValida || enviando || (plan.sinCupo && !plan.team)}
          className={BOTON_PRIMARIO}
        >
          {enviando && <Icono nombre="progress_activity" className="animate-spin text-[16px]" />}
          {enviando ? "Creando…" : "Crear proyecto"}
        </button>
      </footer>
    </form>
  );
}
