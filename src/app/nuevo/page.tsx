import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { Icono, LogoGithub } from "@/components/icono";
import { BOTON_PRIMARIO } from "@/components/ui";
import { enElLimite } from "@/domain/planes";
import { getEnv } from "@/env";
import { ultimoProyecto } from "@/services/miembros";
import { proyectosGratisDe } from "@/services/planes";
import { salir } from "../acciones";
import { misRepos, pedirAccesoARepos, revisar } from "./acciones";
import { Titulo, NuevoProyecto } from "./formulario";

export const metadata: Metadata = { title: "Nuevo proyecto — Repo Hub" };

/**
 * Conectar un repo (HU-02, HU-24) o crearlo (HU-25). `?repo=dueño/nombre` lo trae
 * elegido y `?crear=nombre` abre "Nuevo" con ese nombre.
 */
export default async function PaginaNuevo({ searchParams }: PageProps<"/nuevo">) {
  const sesion = await auth();
  if (!sesion?.user?.miembroId) redirect("/");
  const { repo, crear } = await searchParams;
  const [ultimo, gratis, repos, revisado] = await Promise.all([
    ultimoProyecto(sesion.user.miembroId),
    proyectosGratisDe(sesion.user.miembroId),
    // Sin lista (por ejemplo, si el token se revocó en GitHub) se vuelve a pedir el acceso.
    misRepos(),
    typeof repo === "string" ? revisar(repo) : null,
  ]);

  const aviso = !ultimo && (
    <div className="flex items-center gap-sm rounded-md border border-border bg-surface px-md py-sm text-text-muted">
      <Icono nombre="info" className="shrink-0 text-[18px]" />
      <p className="text-label-sm">
        Aún no tienes proyectos. Crea el primero aquí, o abre el link de invitación que te enviaron.{" "}
        <Link href="/demo" className="underline underline-offset-4 hover:text-text">
          Ver la demo
        </Link>
      </p>
    </div>
  );

  return (
    <div className="flex min-h-screen w-full flex-col">
      <header className="flex w-full items-center justify-between gap-md border-b border-border bg-surface px-lg py-md">
        <Link href="/" className="flex items-center gap-sm">
          <Icono nombre="hub" className="text-[20px] text-primary" />
          <span className="font-headline text-headline-md">Repo Hub</span>
        </Link>
        <div className="flex items-center gap-md">
          <span className="font-mono text-mono-sm text-text-muted">@{sesion.user.handle}</span>
          <form action={salir} className="flex">
            <button type="submit" className="text-label-sm text-text-muted hover:text-text">
              Salir
            </button>
          </form>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-lg px-lg py-xl">
        {repos ? (
          <NuevoProyecto
            key={`${repo}|${crear}`}
            aviso={aviso}
            yo={sesion.user.handle}
            repos={repos}
            elegido={revisado && typeof repo === "string" ? { repo, ...revisado } : null}
            nombre={typeof crear === "string" ? crear : null}
            hayProyectos={Boolean(ultimo)}
            sinCupo={enElLimite("gratis", "proyectos", gratis)}
            permisosGithub={`https://github.com/settings/connections/applications/${getEnv().AUTH_GITHUB_ID}`}
          />
        ) : (
          <>
            {aviso}
            <Titulo />
            <section className="flex flex-col items-start gap-md rounded-lg border border-border bg-surface p-md">
              <h2 className="w-full border-b border-border pb-sm font-headline text-headline-md">Repositorio</h2>
              <p className="text-body-md text-text-muted">
                Para conectar un repo, Repo Hub necesita permiso para escribir en él (scope{" "}
                <code className="font-mono text-mono-sm text-text">repo</code>). Solo se lo pedimos a quien crea el
                proyecto, y solo escribimos en la rama <code className="font-mono text-mono-sm text-text">hub</code> y
                en el bloque de Repo Hub de <code className="font-mono text-mono-sm text-text">AGENTS.md</code>. El
                resto del equipo entra solo con su perfil.
              </p>
              <form action={pedirAccesoARepos}>
                <button type="submit" className={BOTON_PRIMARIO}>
                  <LogoGithub className="h-4 w-4" />
                  Dar acceso a mis repositorios
                </button>
              </form>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
