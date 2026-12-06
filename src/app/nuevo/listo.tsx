"use client";

/** Lo que quedó hecho al conectar un repo (HU-24), con links y lo que falta hacer a mano. */
import Link from "next/link";
import { Bloque } from "@/components/copiar";
import { Icono } from "@/components/icono";
import { BOTON_PRIMARIO, BOTON_SECUNDARIO, LinkGithub, TextoRepo } from "@/components/ui";
import { pasosHechos, type Conexion } from "@/domain/conexion";
import { enlacesGithub } from "@/domain/enlaces";

export function Listo({ conexion: c }: { conexion: Conexion }) {
  const gh = enlacesGithub(c);
  return (
    <section aria-labelledby="t-listo" className="flex flex-col gap-lg">
      <header className="flex flex-col gap-xs">
        {/* El formulario desaparece: el foco pasa al resultado. */}
        <h1
          id="t-listo"
          tabIndex={-1}
          ref={(h) => h?.focus()}
          className="font-headline text-headline-lg focus:outline-none"
        >
          Listo
        </h1>
        <p className="text-body-md text-text-muted">
          <LinkGithub href={gh.repo} className="font-mono text-mono-sm text-text">
            {c.owner}/{c.nombre}
          </LinkGithub>{" "}
          está conectado a Repo Hub.
        </p>
      </header>
      <ul className="flex flex-col gap-sm">
        {pasosHechos(c, gh).map((p) => (
          <li key={p.icono} className="flex items-start gap-sm rounded-lg border border-border bg-surface p-md">
            <Icono
              nombre={p.bien ? "check_circle" : "warning"}
              className={`shrink-0 text-[20px] ${p.bien ? "text-success" : "text-warning"}`}
            />
            <div className="flex min-w-0 flex-1 flex-col items-start gap-sm">
              <p className="text-body-md">
                <TextoRepo>{p.texto}</TextoRepo>
              </p>
              {p.copiar && (
                <div className="w-full">
                  <Bloque texto={p.copiar} etiqueta="Copiar el bloque de AGENTS.md" />
                </div>
              )}
              {p.link && (
                <LinkGithub href={p.link.url} className={p.bien ? "text-label-sm text-text-muted" : BOTON_SECUNDARIO}>
                  {p.link.texto}
                </LinkGithub>
              )}
            </div>
          </li>
        ))}
      </ul>
      <footer className="flex justify-end">
        <Link href={`/p/${c.owner}/${c.nombre}`} className={BOTON_PRIMARIO}>
          Abrir el tablero
        </Link>
      </footer>
    </section>
  );
}
