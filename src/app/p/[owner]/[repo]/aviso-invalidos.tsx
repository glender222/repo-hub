import { Icono } from "@/components/icono";
import { LinkGithub } from "@/components/ui";
import type { EnlacesGithub } from "@/domain/enlaces";

/** Archivos de la rama hub que alguien editó a mano y ya no cumplen el esquema. */
export function AvisoInvalidos({ rutas, enlaces }: { rutas: string[]; enlaces: EnlacesGithub }) {
  if (rutas.length === 0) return null;
  return (
    <div
      role="status"
      className="flex items-start gap-sm rounded-md border border-warning/40 bg-surface px-md py-sm text-label-sm"
    >
      <Icono nombre="warning" className="shrink-0 text-[16px] text-warning" />
      <span>
        {rutas.length === 1
          ? "Este archivo de la rama hub no cumple el formato y no se muestra:"
          : "Estos archivos de la rama hub no cumplen el formato y no se muestran:"}
        {rutas.map((r) => (
          <LinkGithub key={r} href={enlaces.archivo(r)} className="ml-xs font-mono text-mono-sm">
            {r}
          </LinkGithub>
        ))}
      </span>
    </div>
  );
}
