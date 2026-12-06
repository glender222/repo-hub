import type { Metadata } from "next";
import { VistaOnboarding } from "@/components/onboarding";
import { Shell } from "@/components/shell";
import { proyectoDemo } from "@/demo/cargar";
import { ONBOARDING_DEMO } from "@/demo/onboarding";
import { fuentesOnboarding } from "@/domain/onboarding";
import { BannerDemo } from "../banner";

export const metadata: Metadata = { title: "Onboarding · pagos-app (demo) — Repo Hub" };

export default function OnboardingDemo() {
  const proyecto = proyectoDemo();
  const fuentes = fuentesOnboarding(proyecto);
  return (
    <Shell proyecto={proyecto} base="/demo" activa="onboarding" aviso={<BannerDemo />}>
      <VistaOnboarding
        proyecto={proyecto}
        base="/demo"
        plan="gratis"
        usados={1}
        ejemplo
        ultimo={{
          datos: ONBOARDING_DEMO,
          creado: new Date(Date.parse(proyecto.datos.ahora) - 5 * 60_000).toISOString(),
          fuentesItems: fuentes.items.length,
          fuentesDecisiones: fuentes.decisiones.length,
        }}
      />
    </Shell>
  );
}
