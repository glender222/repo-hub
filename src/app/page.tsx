import { redirect } from "next/navigation";
import { auth, signIn } from "@/auth";
import { Icono, LogoGithub } from "@/components/icono";
import { ultimoProyecto } from "@/services/miembros";

/**
 * Entrada (HU-01):
 * - Sin sesión: pantalla de login.
 * - Con sesión y proyectos: tablero del último proyecto.
 * - Con sesión y sin proyectos: "Nuevo proyecto" con el estado vacío.
 * (El link de invitación lleva directo a "Aceptar invitación": /invitacion/[token].)
 */
export default async function Inicio({ searchParams }: PageProps<"/">) {
  const sesion = await auth();
  if (sesion?.user?.miembroId) {
    const ultimo = await ultimoProyecto(sesion.user.miembroId);
    redirect(ultimo ? `/p/${ultimo.repoOwner}/${ultimo.repoNombre}` : "/nuevo");
  }
  const { error } = await searchParams;
  return <Login error={typeof error === "string" ? error : undefined} />;
}

function Login({ error }: { error?: string }) {
  async function entrar() {
    "use server";
    await signIn("github", { redirectTo: "/" });
  }

  return (
    <main className="relative flex min-h-screen w-full flex-col items-center justify-center gap-md overflow-hidden bg-background p-lg">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center select-none"
      >
        <div className="aurora-blob aurora-blob-a" />
        <div className="aurora-blob aurora-blob-b" />
        <div className="aurora-blob aurora-blob-c" />
      </div>

      <div className="relative z-10 w-full max-w-[28rem]">
        <div aria-hidden className="aurora-contorno" />
        <section
          aria-labelledby="login-titulo"
          className="relative flex w-full flex-col gap-lg rounded-lg border border-border bg-surface p-lg"
        >
          <header className="flex flex-col gap-xs">
            <div className="flex items-center gap-sm">
              <Icono nombre="hub" className="text-[24px] text-text" />
              <h1 id="login-titulo" className="font-headline text-headline-lg text-text">
                Repo Hub
              </h1>
            </div>
            <p className="text-body-md text-text-muted">El repo recuerda, la plataforma coordina.</p>
          </header>

          <ul className="flex flex-col gap-sm border-y border-border py-md">
            <li className="flex items-center gap-sm">
              <Icono nombre="group" className="shrink-0 text-[18px] text-text-muted" />
              <span className="text-body-md">Quién está en qué, para humanos y sus agentes</span>
            </li>
            <li className="flex items-center gap-sm">
              <Icono nombre="notifications" className="shrink-0 text-[18px] text-text-muted" />
              <span className="text-body-md">Avisos cuando un trabajo sale del plan</span>
            </li>
            <li className="flex items-center gap-sm">
              <Icono nombre="fork_right" className="shrink-0 text-[18px] text-text-muted" />
              <span className="text-body-md">
                Todo queda en git, en la rama <span className="font-mono text-mono-sm">hub</span>
              </span>
            </li>
          </ul>

          <div className="flex flex-col gap-sm">
            {error && (
              <p
                role="alert"
                className="rounded-md border border-danger/40 bg-danger/10 px-sm py-xs text-label-sm text-danger"
              >
                No pudimos completar el ingreso con GitHub. Inténtalo de nuevo.
              </p>
            )}
            <form action={entrar}>
              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-sm rounded-md bg-primary px-md py-sm font-label text-label-sm text-on-primary transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none active:opacity-80"
              >
                <LogoGithub />
                Entrar con GitHub
              </button>
            </form>
            <p className="text-center text-label-sm text-text-muted">
              Solo usamos tu identidad de GitHub. El acceso al repositorio lo conecta el owner del proyecto.
            </p>
          </div>
        </section>
      </div>

      <p className="relative z-10 px-xs py-xs text-label-sm text-text-muted">
        ¿Te invitaron? Abre el link de invitación que recibiste.
      </p>
    </main>
  );
}
