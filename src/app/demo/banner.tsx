import Link from "next/link";
import { Icono } from "@/components/icono";
import { LinkGithub } from "@/components/ui";
import { enlacesGithub } from "@/domain/enlaces";
import { REPO_DEMO } from "@/demo/repo";

export function BannerDemo() {
  return (
    <div className="flex items-center justify-between gap-md rounded-md border border-border bg-surface-raised px-md py-sm text-label-sm text-text-muted">
      <div className="flex items-start gap-sm">
        <Icono nombre="visibility" className="shrink-0 text-[16px]" />
        <p>
          Demo de solo lectura. Los datos de{" "}
          <LinkGithub href={enlacesGithub(REPO_DEMO).repo} className="font-mono text-mono-sm text-text">
            {REPO_DEMO.nombre}
          </LinkGithub>{" "}
          los sembró el autor de Repo Hub: Ana, Beto y Clara son personas ficticias y los commits de la actividad son de
          ejemplo.
        </p>
      </div>
      <Link href="/" className="shrink-0 underline underline-offset-4 hover:text-text">
        Entrar con GitHub
      </Link>
    </div>
  );
}
