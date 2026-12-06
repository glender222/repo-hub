import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth, signOut, tokenRepoCifrado } from "@/auth";
import { Icono, LogoGithub } from "@/components/icono";
import { ultimoProyecto } from "@/services/miembros";
import { enElLimite } from "@/domain/planes";
import { proyectosGratisDe } from "@/services/planes";
import { reposDisponibles, type RepoDisponible } from "@/services/proyectos";
import { pedirAccesoARepos } from "./acciones";
import { FormularioNuevo } from "./formulario";

export const metadata: Metadata = { title: "Nuevo proyecto — Repo Hub" };

/** HU-02: Nuevo proyecto (pantalla "Nuevo proyecto" de Stitch). */
export default async function NuevoProyecto() {
  const sesion = await auth();
  if (!sesion?.user?.miembroId) redirect("/");
  const hayProyectos = Boolean(await ultimoProyecto(sesion.user.miembroId));

  const sinCupo = enElLimite("gratis", "proyectos", await proyectosGratisDe(sesion.user.miembroId));

  const token = await tokenRepoCifrado();
  let repos: RepoDisponible[] | null = null;
  if (token) {
    // Si el token se revocó en GitHub, se vuelve a pedir el acceso.
    repos = await reposDisponibles(token).catch(() => null);
  }

  async function salir() {
    "use server";
    await signOut({ redirectTo: "/" });
  }

  return (
    <div className="flex min-h-screen w-full flex-col">
      <header className="flex w-full items-center justify-between gap-md border-b border-border bg-surface px-lg py-md">
        <Link href="/" className="flex items-center gap-sm">
          <Icono nombre="hub" className="text-[20px] text-primary" />
          <span className="font-headline text-headline-md">Repo Hub</span>
        </Link>
        <div className="flex items-center gap-md">
          <span className="font-mono text-mono-sm text-text-muted">@{sesion.user.handle}</span>
          <form action={salir}>
            <button type="submit" className="text-label-sm text-text-muted hover:text-text">
              Salir
            </button>
          </form>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-lg px-lg py-xl">
        {!hayProyectos && (
          <div className="flex items-center gap-sm rounded-md border border-border bg-surface px-md py-sm text-text-muted">
            <Icono nombre="info" className="shrink-0 text-[18px]" />
            <p className="text-label-sm">
              Aún no tienes proyectos. Crea uno conectando un repositorio, o abre el link de invitación que te enviaron.{" "}
              <Link href="/demo" className="underline underline-offset-4 hover:text-text">
                Ver la demo
              </Link>
            </p>
          </div>
        )}

        <header className="flex flex-col gap-xs">
          <h1 className="font-headline text-headline-lg">Nuevo proyecto</h1>
          <p className="text-body-md text-text-muted">Conecta un repositorio de GitHub, nuevo o existente.</p>
        </header>

        {repos ? (
          <FormularioNuevo repos={repos} hayProyectos={hayProyectos} sinCupo={sinCupo} />
        ) : (
          <section className="flex flex-col items-start gap-md rounded-lg border border-border bg-surface p-md">
            <h2 className="w-full border-b border-border pb-sm font-headline text-headline-md">Repositorio</h2>
            <p className="text-body-md text-text-muted">
              Para conectar un repo, Repo Hub necesita permiso para escribir en él (scope{" "}
              <code className="font-mono text-mono-sm text-text">repo</code>). Solo se lo pedimos a quien crea el
              proyecto, y solo escribimos en la rama <code className="font-mono text-mono-sm text-text">hub</code> y en
              el bloque de Repo Hub de <code className="font-mono text-mono-sm text-text">AGENTS.md</code>. El resto del
              equipo entra solo con su perfil.
            </p>
            <form action={pedirAccesoARepos}>
              <button
                type="submit"
                className="inline-flex items-center gap-sm rounded-md bg-primary px-md py-sm text-label-sm text-on-primary hover:opacity-90"
              >
                <LogoGithub className="h-4 w-4" />
                Dar acceso a mis repositorios
              </button>
            </form>
          </section>
        )}
      </main>
    </div>
  );
}
