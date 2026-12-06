import Link from "next/link";
import { redirect } from "next/navigation";
import { auth, signOut } from "@/auth";
import { Icono } from "@/components/icono";

/** Nuevo proyecto. En el esqueleto (HU-22) solo muestra el estado vacío; la conexión del repo es HU-02. */
export default async function NuevoProyecto() {
  const sesion = await auth();
  if (!sesion?.user?.miembroId) redirect("/");

  async function salir() {
    "use server";
    await signOut({ redirectTo: "/" });
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-lg p-lg">
      <section className="flex w-full max-w-lg flex-col gap-lg rounded-lg border border-border bg-surface p-lg">
        <header className="flex items-center justify-between gap-sm">
          <div className="flex items-center gap-sm">
            <Icono nombre="hub" className="text-[20px] text-primary" />
            <span className="font-headline text-headline-md">Repo Hub</span>
          </div>
          <span className="font-mono text-mono-sm text-text-muted">@{sesion.user.handle}</span>
        </header>

        <div className="flex flex-col items-center gap-sm rounded-md border border-dashed border-border px-md py-xl text-center">
          <Icono nombre="folder_open" className="text-[32px] text-text-muted" />
          <h1 className="font-headline text-headline-md">Todavía no tienes proyectos</h1>
          <p className="max-w-sm text-body-md text-text-muted">
            Conecta un repositorio de GitHub: Repo Hub crea la rama <span className="font-mono text-mono-sm">hub</span>{" "}
            con el plan del equipo y empieza a seguir sus ramas.
          </p>
          <span className="mt-sm inline-flex items-center gap-sm rounded-md border border-border bg-surface-raised px-md py-sm text-label-sm text-text-muted">
            <Icono nombre="add_link" className="text-[16px]" />
            Conectar repositorio (próximamente)
          </span>
        </div>

        <footer className="flex items-center justify-between text-label-sm text-text-muted">
          <Link href="/demo" className="underline underline-offset-4 hover:text-text">
            Ver la demo de pagos-app
          </Link>
          <form action={salir}>
            <button type="submit" className="hover:text-text">
              Salir
            </button>
          </form>
        </footer>
      </section>
    </main>
  );
}
