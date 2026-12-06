import Link from "next/link";
import { Icono } from "@/components/icono";

export function BannerDemo() {
  return (
    <div className="flex items-center justify-between gap-md rounded-md border border-border bg-surface-raised px-md py-sm text-label-sm text-text-muted">
      <span className="flex items-center gap-sm">
        <Icono nombre="visibility" className="text-[16px]" />
        Demo de solo lectura: el proyecto <span className="font-mono text-mono-sm text-text">pagos-app</span> con datos
        fijos. Todo lo que ves lo calcula el dominio de Repo Hub a partir de la rama hub y las ramas del repo.
      </span>
      <Link href="/" className="shrink-0 underline underline-offset-4 hover:text-text">
        Entrar con GitHub
      </Link>
    </div>
  );
}
