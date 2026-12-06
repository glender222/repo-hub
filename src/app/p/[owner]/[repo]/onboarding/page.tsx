import type { Metadata } from "next";
import { VistaOnboarding } from "@/components/onboarding";
import { ultimoOnboarding } from "@/services/onboarding";
import { onboardingsDelMes } from "@/services/planes";
import { proyectoDeLaRuta } from "../cargar";
import { Pantalla } from "../pantalla";

export async function generateMetadata({ params }: PageProps<"/p/[owner]/[repo]/onboarding">): Promise<Metadata> {
  const { repo } = await params;
  return { title: `Onboarding · ${repo} — Repo Hub` };
}

export default async function OnboardingProyecto({ params }: PageProps<"/p/[owner]/[repo]/onboarding">) {
  const { owner, repo } = await params;
  const p = await proyectoDeLaRuta(owner, repo);
  const { proyecto, base, editor, id, plan } = p;
  const [ultimo, usados] = await Promise.all([ultimoOnboarding(id), onboardingsDelMes(id)]);
  return (
    <Pantalla p={p} activa="onboarding">
      <VistaOnboarding
        proyecto={proyecto}
        base={base}
        editor={editor}
        plan={plan}
        usados={usados}
        ultimo={ultimo && { ...ultimo, creado: ultimo.creado.toISOString() }}
      />
    </Pantalla>
  );
}
