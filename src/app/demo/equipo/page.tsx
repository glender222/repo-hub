import type { Metadata } from "next";
import { Equipo } from "@/components/equipo";
import { Shell } from "@/components/shell";
import { proyectoDemo } from "@/demo/cargar";
import { BannerDemo } from "../banner";

export const metadata: Metadata = { title: "Equipo · pagos-app (demo) — Repo Hub" };

export default function EquipoDemo() {
  const proyecto = proyectoDemo();
  return (
    <Shell proyecto={proyecto} base="/demo" activa="equipo" aviso={<BannerDemo />}>
      <Equipo proyecto={proyecto} base="/demo" />
    </Shell>
  );
}
