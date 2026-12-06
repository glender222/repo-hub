import { Icono } from "@/components/icono";

/** Archivos de la rama hub que alguien editó a mano y ya no cumplen el esquema. */
export function AvisoInvalidos({ rutas }: { rutas: string[] }) {
  if (rutas.length === 0) return null;
  return (
    <div
      role="status"
      className="flex items-start gap-sm rounded-md border border-warning/40 bg-surface px-md py-sm text-label-sm"
    >
      <Icono nombre="warning" className="shrink-0 text-[16px] text-warning" />
      <span>
        No se muestran {rutas.length === 1 ? "este archivo" : "estos archivos"} de la rama hub porque no cumplen el
        formato:{" "}
        {rutas.map((r) => (
          <code key={r} className="mx-xs font-mono text-mono-sm">
            {r}
          </code>
        ))}
      </span>
    </div>
  );
}
