import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { auth, signIn, signOut } from "@/auth";
import { Icono, LogoGithub } from "@/components/icono";
import { BOTON_PRIMARIO } from "@/components/ui";
import { enElLimite } from "@/domain/planes";
import { iniciales } from "@/domain/vista";
import { esMiembro, invitacionVigente, tieneAccesoAlRepo } from "@/services/invitaciones";
import { contarMiembros } from "@/services/planes";
import { FormularioUnirme } from "./formulario";

// El link es secreto: que no salga en buscadores ni en el Referer.
export const metadata: Metadata = {
  title: "Aceptar invitación — Repo Hub",
  robots: { index: false },
  referrer: "no-referrer",
};

function Marco({ children }: { children: ReactNode }) {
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
      <div className="relative z-10 w-full max-w-[32rem]">
        <div aria-hidden className="aurora-contorno" />
        <section className="relative flex w-full flex-col gap-lg rounded-lg border border-border bg-surface p-lg">
          <div className="flex items-center gap-sm">
            <Icono nombre="hub" className="text-[24px] text-text" />
            <h1 className="font-headline text-headline-lg">Repo Hub</h1>
          </div>
          {children}
        </section>
      </div>
    </main>
  );
}

function Verificacion({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <li className="flex items-center gap-sm text-body-md">
      <Icono
        nombre={ok ? "check_circle" : "cancel"}
        className={`shrink-0 text-[18px] ${ok ? "text-success" : "text-danger"}`}
      />
      <span>{children}</span>
    </li>
  );
}

/** HU-17: Aceptar invitación (pantalla de Stitch). */
export default async function AceptarInvitacion({ params }: PageProps<"/invitacion/[token]">) {
  const { token } = await params;
  const [sesion, inv] = await Promise.all([auth(), invitacionVigente(token)]);
  if (!inv) {
    return (
      <Marco>
        <p className="text-body-md">
          Esta invitación venció o ya no es válida. Los links duran 7 días: pide uno nuevo a quien te invitó.
        </p>
        <Link href="/" className="text-label-sm text-text-muted underline underline-offset-4 hover:text-text">
          Ir a Repo Hub
        </Link>
      </Marco>
    );
  }

  const yo = sesion?.user?.miembroId ? sesion.user : null;
  const completo = `${inv.p.repoOwner}/${inv.p.repoNombre}`;
  if (yo && (await esMiembro(inv.p.id, yo.miembroId))) redirect(`/p/${completo}`);

  const invita = inv.invita.nombre ?? inv.invita.handle;
  const acceso = yo ? await tieneAccesoAlRepo(inv.p, yo.handle) : false;
  const lleno = enElLimite(inv.p.plan, "miembros", await contarMiembros(inv.p.id));
  const destino = `/invitacion/${token}`;

  async function entrar() {
    "use server";
    await signIn("github", { redirectTo: destino });
  }
  async function cambiarCuenta() {
    "use server";
    await signOut({ redirectTo: destino });
  }

  return (
    <Marco>
      <div className="flex items-center gap-sm">
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-surface-raised text-label-sm">
          {iniciales(invita)}
        </span>
        <p className="text-body-md">
          {invita} te invitó a <span className="font-mono text-mono-sm">{inv.p.repoNombre}</span>
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-sm rounded-md border border-border bg-background p-sm">
        <span className="flex min-w-0 items-center gap-sm">
          <LogoGithub className="h-4 w-4 text-text-muted" />
          <span className="font-mono text-mono-sm">{completo}</span>
        </span>
        <span className="rounded-full border border-border bg-surface-raised px-sm py-xs text-label-sm text-text-muted">
          miembro
        </span>
      </div>

      {!yo ? (
        <form action={entrar}>
          <button type="submit" className={`${BOTON_PRIMARIO} w-full`}>
            <LogoGithub className="h-4 w-4" />
            Entrar con GitHub para aceptar
          </button>
        </form>
      ) : (
        <>
          <ul className="flex flex-col gap-sm">
            <Verificacion ok>
              Sesión iniciada como <span className="font-mono text-mono-sm">@{yo.handle}</span>
            </Verificacion>
            <Verificacion ok={acceso}>
              {acceso ? "Tienes acceso a " : "No tienes acceso a "}
              <span className="font-mono text-mono-sm">{completo}</span> en GitHub
            </Verificacion>
          </ul>
          {!acceso && (
            <p className="text-label-sm text-text-muted">
              Pide que te agreguen como colaborador del repo en GitHub y vuelve a abrir este link.
            </p>
          )}
          {lleno && (
            <p className="text-label-sm text-warning">
              El proyecto ya tiene los 5 miembros del plan Gratis. {invita} puede pasarlo al plan Team desde Ajustes.
            </p>
          )}
          <div className="flex flex-col gap-sm">
            <FormularioUnirme token={token} puede={acceso && !lleno} />
            <p className="text-center text-label-sm text-text-muted">
              Después podrás conectar tu agente desde Ajustes.
            </p>
            <form action={cambiarCuenta} className="flex justify-center pt-xs">
              <button
                type="submit"
                className="text-label-sm text-text-muted underline underline-offset-4 hover:text-text"
              >
                No soy yo, cambiar de cuenta
              </button>
            </form>
          </div>
        </>
      )}
    </Marco>
  );
}
