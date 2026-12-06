/** Tablero sin ítems (HU-25): por dónde empezar. "Nuevo ítem" es la única acción primaria. */
import Link from "next/link";
import type { ReactNode } from "react";
import { plural } from "@/domain/vista";
import { Icono } from "./icono";
import { BOTON_SECUNDARIO } from "./ui";

export function PrimerosPasos({
  base,
  nuevoItem,
  ramas,
  esOwner,
}: {
  base: string;
  nuevoItem: ReactNode;
  /** Ramas activas sin ítem: lo que el repo ya tenía al conectarlo. */
  ramas: number;
  /** Solo el owner puede invitar. */
  esOwner: boolean;
}) {
  return (
    <section aria-labelledby="t-empezar" className="flex flex-col gap-md">
      <header className="flex flex-col gap-xs">
        <h2 id="t-empezar" className="font-headline text-headline-md">
          Por dónde empezar
        </h2>
        <p className="text-body-md text-text-muted">El proyecto está conectado y todavía no tiene ítems.</p>
      </header>
      <ul className="grid grid-cols-[repeat(auto-fit,minmax(16rem,1fr))] gap-md">
        <Paso icono="add_task" titulo="Crea el primer ítem" accion={nuevoItem}>
          Una feature, un bug o un refactor, con sus tareas y las carpetas que va a tocar: con eso Repo Hub avisa si dos
          personas van a cruzarse.
          {ramas > 0 && (
            <>
              {" "}
              También puedes empezar por lo que ya está en marcha:{" "}
              <Link href={`${base}/sin-vincular`} className="whitespace-nowrap text-text underline underline-offset-4">
                {plural(ramas, "rama sin ítem", "ramas sin ítem")}
              </Link>
              .
            </>
          )}
        </Paso>
        <Paso
          icono="smart_toy"
          titulo="Conecta tu agente"
          accion={
            <Link href={`${base}/ajustes#mi-agente`} className={BOTON_SECUNDARIO}>
              Conectar mi agente
            </Link>
          }
        >
          Claude Code, Cursor u otro agente lee el plan, toma tareas y registra decisiones por MCP, con tus permisos.
        </Paso>
        {esOwner && (
          <Paso
            icono="group_add"
            titulo="Invita al equipo"
            accion={
              <Link href={`${base}/ajustes#equipo`} className={BOTON_SECUNDARIO}>
                Invitar al equipo
              </Link>
            }
          >
            Con un link, cada persona entra con su cuenta de GitHub y ve quién tiene cada tarea.
          </Paso>
        )}
      </ul>
    </section>
  );
}

function Paso({
  icono,
  titulo,
  accion,
  children,
}: {
  icono: string;
  titulo: string;
  accion: ReactNode;
  children: ReactNode;
}) {
  return (
    <li className="flex flex-col items-start gap-sm rounded-lg border border-border bg-surface p-md">
      <h3 className="flex items-center gap-sm text-body-md font-semibold">
        <Icono nombre={icono} className="text-[20px] text-text-muted" />
        {titulo}
      </h3>
      <p className="flex-1 pb-sm text-body-md text-pretty text-text-muted">{children}</p>
      {accion}
    </li>
  );
}
