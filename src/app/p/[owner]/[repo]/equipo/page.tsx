import type { Metadata } from "next";
import { Equipo } from "@/components/equipo";
import { proyectoDeLaRuta } from "../cargar";
import { Pantalla } from "../pantalla";

export async function generateMetadata({ params }: PageProps<"/p/[owner]/[repo]/equipo">): Promise<Metadata> {
  const { repo } = await params;
  return { title: `Equipo · ${repo} — Repo Hub` };
}

export default async function EquipoProyecto({ params }: PageProps<"/p/[owner]/[repo]/equipo">) {
  const { owner, repo } = await params;
  const p = await proyectoDeLaRuta(owner, repo);
  const { proyecto, base, editor } = p;
  return (
    <Pantalla p={p} activa="equipo">
      <Equipo proyecto={proyecto} base={base} editor={editor} />
    </Pantalla>
  );
}
