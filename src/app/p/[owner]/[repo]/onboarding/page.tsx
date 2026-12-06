import type { Metadata } from "next";
import { VistaOnboarding } from "@/components/onboarding";
import { Shell } from "@/components/shell";
import { ultimoOnboarding } from "@/services/onboarding";
import { onboardingsDelMes } from "@/services/planes";
import { AvisoHub } from "../aviso-hub";
import { proyectoDeLaRuta } from "../cargar";

export async function generateMetadata({ params }: PageProps<"/p/[owner]/[repo]/onboarding">): Promise<Metadata> {
  const { repo } = await params;
  return { title: `Onboarding · ${repo} — Repo Hub` };
}

export default async function OnboardingProyecto({ params }: PageProps<"/p/[owner]/[repo]/onboarding">) {
  const { owner, repo } = await params;
  const { proyecto, base, invalidos, externas, editor, id, plan } = await proyectoDeLaRuta(owner, repo);
  const [ultimo, usados] = await Promise.all([ultimoOnboarding(id), onboardingsDelMes(id)]);
  return (
    <Shell
      proyecto={proyecto}
      base={base}
      activa="onboarding"
      aviso={<AvisoHub invalidos={invalidos} externas={externas} editor={editor} />}
    >
      <VistaOnboarding
        proyecto={proyecto}
        base={base}
        editor={editor}
        plan={plan}
        usados={usados}
        ultimo={ultimo && { ...ultimo, creado: ultimo.creado.toISOString() }}
      />
    </Shell>
  );
}
