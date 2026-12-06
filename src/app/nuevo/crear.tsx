"use client";

/** Nombrar un repo nuevo (HU-25). El formulario que lo envía está más abajo, en `Configurar`. */
import { LinkGithub, TextoRepo } from "@/components/ui";
import { nombreDeRepo } from "@/domain/conexion";
import { urlCrearRepo } from "@/domain/enlaces";
import { CAMPO, Campo, FORMULARIO } from "./partes";

export function RepoNuevo({
  yo,
  nombre,
  setNombre,
  privado,
  setPrivado,
}: {
  yo: string;
  nombre: string;
  setNombre: (nombre: string) => void;
  privado: boolean;
  setPrivado: (si: boolean) => void;
}) {
  const final = nombreDeRepo(nombre);
  return (
    <>
      <Campo
        etiqueta="Nombre"
        ayuda={
          final && final !== nombre.trim() ? (
            <TextoRepo>{`Se va a llamar \`${final}\`: GitHub no admite espacios, acentos ni símbolos.`}</TextoRepo>
          ) : null
        }
      >
        {(atributos) => (
          <div className="flex w-full items-center gap-sm">
            <span className="shrink-0 font-mono text-mono-sm text-text-muted">{yo} /</span>
            <input
              {...atributos}
              form={FORMULARIO}
              name="nombre"
              required
              autoFocus
              autoComplete="off"
              spellCheck={false}
              maxLength={100}
              placeholder="mi-app"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              className={`${CAMPO} w-full max-w-[20rem] placeholder:text-text-muted/60`}
            />
          </div>
        )}
      </Campo>
      <fieldset className="flex flex-wrap items-center gap-lg">
        <legend className="sr-only">Visibilidad</legend>
        {[true, false].map((si) => (
          <label key={String(si)} className="flex items-center gap-sm text-body-md">
            <input
              type="radio"
              form={FORMULARIO}
              name="visibilidad"
              value={si ? "privado" : "publico"}
              checked={privado === si}
              onChange={() => setPrivado(si)}
              className="accent-primary"
            />
            {si ? "Privado" : "Público"}
          </label>
        ))}
      </fieldset>
      <p className="text-label-sm text-text-muted">
        ¿Va en una organización?{" "}
        <LinkGithub href={urlCrearRepo({ nombre: final, privado })} className="text-text">
          Créalo en GitHub
        </LinkGithub>{" "}
        y conéctalo desde Existente.
      </p>
    </>
  );
}
