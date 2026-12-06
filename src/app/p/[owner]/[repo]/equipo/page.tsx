import type { Metadata } from "next";
import { Equipo } from "@/components/equipo";
import { Shell } from "@/components/shell";
import { AvisoHub } from "../aviso-hub";
import { proyectoDeLaRuta } from "../cargar";

export async function generateMetadata({ params }: PageProps<"/p/[owner]/[repo]/equipo">): Promise<Metadata> {
  const { repo } = await params;
  return { title: `Equipo · ${repo} — Repo Hub` };
}

export default async function EquipoProyecto({ params }: PageProps<"/p/[owner]/[repo]/equipo">) {
  const { owner, repo } = await params;
  const { proyecto, base, invalidos, externas, editor } = await proyectoDeLaRuta(owner, repo);
  return (
    <Shell
      proyecto={proyecto}
      base={base}
      activa="equipo"
      aviso={<AvisoHub invalidos={invalidos} externas={externas} editor={editor} />}
    >
      <Equipo proyecto={proyecto} base={base} editor={editor} />
    </Shell>
  );
}
