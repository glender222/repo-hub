"use client";

/**
 * Nuevo proyecto: conectar un repo que ya existe (HU-24) o crear uno (HU-25). Con el
 * repo elegido o nombrado aparecen la configuración y qué va a pasar; al terminar, "Listo".
 */
import { useActionState, useEffect, useState, type ReactNode } from "react";
import { Icono } from "@/components/icono";
import { bloqueoDe, nombreDeRepo, pasosDeConexion, pasosDeCreacion } from "@/domain/conexion";
import type { RepoDisponible } from "@/services/proyectos";
import { conectar, crear, misRepos, revisar, type EstadoConexion } from "./acciones";
import { Configurar } from "./configurar";
import { RepoNuevo } from "./crear";
import { RepoExistente, type Elegido } from "./existente";
import { Listo } from "./listo";
import { Seccion } from "./partes";

const SIN_INTENTOS: EstadoConexion = { conexion: null, error: null, repo: null };

export function Titulo() {
  return (
    <header className="flex flex-col gap-xs">
      <h1 className="font-headline text-headline-lg">Nuevo proyecto</h1>
      <p className="text-body-md text-text-muted">Conecta un repositorio de GitHub o crea uno.</p>
    </header>
  );
}

export function NuevoProyecto({
  aviso,
  yo,
  repos: reposIniciales,
  elegido: inicial,
  nombre: nombreInicial,
  hayProyectos,
  sinCupo,
  permisosGithub,
}: {
  /** Para quien todavía no tiene proyectos. Se va con el formulario al terminar. */
  aviso: ReactNode;
  yo: string;
  repos: RepoDisponible[];
  elegido: Elegido | null;
  /** Nombre de un repo por crear. Con null, la pantalla abre en "Existente". */
  nombre: string | null;
  hayProyectos: boolean;
  sinCupo: boolean;
  permisosGithub: string;
}) {
  const [existente, conectarRepo, conectando] = useActionState(conectar, SIN_INTENTOS);
  const [nuevo, crearRepo, creando] = useActionState(crear, SIN_INTENTOS);
  const [repos, setRepos] = useState(reposIniciales);
  const [esNuevo, setEsNuevo] = useState(nombreInicial !== null || repos.length === 0);
  const [elegido, setElegido] = useState(inicial);
  const [nombre, setNombre] = useState(nombreInicial ?? "");
  const [privado, setPrivado] = useState(true);
  /** Claves escritas a mano y ramas base elegidas, por repo ("" es el nuevo): no se pierden al cambiar de pestaña. */
  const [claves, setClaves] = useState<Record<string, string>>({});
  const [bases, setBases] = useState<Record<string, string>>({});
  const [team, elegirTeam] = useState(false);

  // Al volver de GitHub (dar acceso a una organización, crear un repo ahí) la lista se pone al día.
  useEffect(() => {
    const alVolver = async () => {
      if (document.visibilityState !== "visible") return;
      const alDia = await misRepos().catch(() => null);
      if (alDia) setRepos(alDia);
    };
    document.addEventListener("visibilitychange", alVolver);
    return () => document.removeEventListener("visibilitychange", alVolver);
  }, []);

  async function elegir(repo: string | null) {
    setElegido(repo === null ? null : { repo, revision: null, error: null });
    if (repo === null) return;
    const r = await revisar(repo).catch(() => ({
      revision: null,
      error: "No se pudo revisar el repo. Prueba de nuevo.",
    }));
    // Si entretanto eligió otro, este resultado ya no vale.
    setElegido((actual) => (actual?.repo === repo ? { repo, ...r } : actual));
  }

  const conexion = existente.conexion ?? nuevo.conexion;
  if (conexion) return <Listo conexion={conexion} />;

  const revision = elegido?.revision;
  const repo = esNuevo ? "" : (elegido?.repo ?? "");
  const base = bases[repo] ?? revision?.ramas[0] ?? "";
  const final = nombreDeRepo(nombre);
  const comun = {
    clave: claves[repo],
    escribirClave: (clave: string) => setClaves({ ...claves, [repo]: clave }),
    plan: { sinCupo, team, elegirTeam },
    hayProyectos,
  };
  return (
    <>
      {aviso}
      <Titulo />
      <Seccion titulo="Repositorio">
        <div
          role="group"
          aria-label="Repositorio existente o nuevo"
          className="grid grid-cols-2 gap-xs self-start rounded-md border border-border bg-background p-xs"
        >
          {[false, true].map((valor) => (
            <button
              key={String(valor)}
              type="button"
              aria-pressed={esNuevo === valor}
              onClick={() => setEsNuevo(valor)}
              className={`inline-flex w-32 items-center justify-center gap-xs rounded-sm border py-xs text-label-sm transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
                esNuevo === valor
                  ? "border-border bg-surface-raised text-text"
                  : "border-transparent text-text-muted hover:text-text"
              }`}
            >
              {valor ? "Nuevo" : "Existente"}
              {esNuevo === valor && <Icono nombre="check" className="text-[14px]" />}
            </button>
          ))}
        </div>
        {esNuevo ? (
          <RepoNuevo {...{ yo, nombre, setNombre, privado, setPrivado }} />
        ) : (
          <RepoExistente {...{ repos, elegido, elegir, permisosGithub }} enfocar={elegido?.repo !== inicial?.repo} />
        )}
      </Seccion>

      {esNuevo
        ? final && (
            <Configurar
              {...comun}
              accion={crearRepo}
              enviando={creando}
              error={nuevo.error}
              continuar={nuevo.repo}
              nombre={final}
              pasos={pasosDeCreacion({ owner: yo, nombre: final, privado })}
            />
          )
        : revision &&
          !bloqueoDe(revision) && (
            <Configurar
              key={repo}
              {...comun}
              accion={conectarRepo}
              enviando={conectando}
              error={existente.repo === repo ? existente.error : null}
              nombre={revision.nombre}
              hub={revision.hub !== "ajena" ? revision.hub : null}
              base={{
                ramas: revision.ramas,
                elegida: base,
                elegir: (rama) => setBases({ ...bases, [repo]: rama }),
              }}
              pasos={pasosDeConexion(revision, base)}
            >
              <input type="hidden" name="repo" value={repo} />
            </Configurar>
          )}
    </>
  );
}
