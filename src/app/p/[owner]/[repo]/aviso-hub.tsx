import { BotonSincronizar } from "@/components/editor/controles";
import { AvisoExterna } from "@/components/editor/externa";
import { Icono } from "@/components/icono";
import { TextoRepo } from "@/components/ui";
import { AvisoInvalidos } from "./aviso-invalidos";
import type { ProyectoDeLaRuta } from "./cargar";

/** Avisos sobre la rama hub que se ven en todas las pantallas del proyecto. */
export function AvisoHub({ p }: { p: ProyectoDeLaRuta }) {
  return (
    <>
      {p.errorSync && (
        <div
          role="alert"
          className="flex w-full flex-wrap items-center justify-between gap-md rounded-md border border-l-4 border-border border-l-danger bg-surface p-md"
        >
          <div className="flex min-w-0 flex-1 items-start gap-sm">
            <Icono nombre="sync_problem" className="shrink-0 text-[20px] text-danger" />
            <p className="text-body-md">
              Este proyecto todavía no se pudo sincronizar. <TextoRepo>{p.errorSync}</TextoRepo>
            </p>
          </div>
          <BotonSincronizar editor={p.editor} texto="Reintentar" />
        </div>
      )}
      {p.externas.map((e) => (
        <AvisoExterna key={e.sha} externa={e} editor={p.editor} />
      ))}
      <AvisoInvalidos rutas={p.invalidos} enlaces={p.proyecto.enlaces} />
    </>
  );
}
