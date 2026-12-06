import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Detalle } from "@/components/detalle";
import { Shell } from "@/components/shell";
import { AvisoInvalidos } from "../../aviso-invalidos";
import { proyectoDeLaRuta } from "../../cargar";

export async function generateMetadata({ params }: PageProps<"/p/[owner]/[repo]/items/[id]">): Promise<Metadata> {
  const { id, repo } = await params;
  return { title: `${id.toUpperCase()} · ${repo} — Repo Hub` };
}

export default async function DetalleProyecto({ params }: PageProps<"/p/[owner]/[repo]/items/[id]">) {
  const { owner, repo, id } = await params;
  const { proyecto, base, invalidos, editor } = await proyectoDeLaRuta(owner, repo);
  const itemId = id.toUpperCase();
  if (!proyecto.datos.items.some((i) => i.id === itemId)) notFound();
  return (
    <Shell proyecto={proyecto} base={base} activa="tablero" aviso={<AvisoInvalidos rutas={invalidos} />}>
      <Detalle proyecto={proyecto} base={base} id={itemId} editor={editor} />
    </Shell>
  );
}
