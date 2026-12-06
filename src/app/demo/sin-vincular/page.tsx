import type { Metadata } from "next";
import { Shell } from "@/components/shell";
import { SinVincular } from "@/components/sin-vincular";
import { proyectoDemo } from "@/demo/cargar";
import { siguienteIdDe } from "@/domain/vista";
import { BannerDemo } from "../banner";

export const metadata: Metadata = { title: "Sin vincular · pagos-app (demo) — Repo Hub" };

export default async function SinVincularDemo({ searchParams }: PageProps<"/demo/sin-vincular">) {
  const { crear } = await searchParams;
  const proyecto = proyectoDemo();
  // Como en la pantalla de Stitch: la rama con cruce abierta por defecto.
  const seleccionada =
    typeof crear === "string" ? crear : (proyecto.avisos.find((a) => a.tipo === "sin_item")?.rama ?? null);
  return (
    <Shell proyecto={proyecto} base="/demo" activa="sin-vincular" aviso={<BannerDemo />}>
      <SinVincular
        proyecto={proyecto}
        base="/demo"
        seleccionada={seleccionada}
        siguienteId={siguienteIdDe(proyecto.datos.items, proyecto.datos.config.clave)}
      />
    </Shell>
  );
}
