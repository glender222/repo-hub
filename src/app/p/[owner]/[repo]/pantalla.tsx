import type { ReactNode } from "react";
import { Selector } from "@/components/selector";
import { Shell, type Seccion } from "@/components/shell";
import { AvisoHub } from "./aviso-hub";
import type { ProyectoDeLaRuta } from "./cargar";

/** Pantalla de un proyecto real: barra lateral con el selector, avisos de la rama hub y contenido. */
export function Pantalla({ p, activa, children }: { p: ProyectoDeLaRuta; activa: Seccion; children: ReactNode }) {
  return (
    <Shell
      proyecto={p.proyecto}
      base={p.base}
      activa={activa}
      selector={<Selector proyectos={p.proyectos} actual={p.proyecto.datos.repo} />}
      aviso={<AvisoHub p={p} />}
    >
      {children}
    </Shell>
  );
}
