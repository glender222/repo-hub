import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Detalle } from "@/components/detalle";
import { proyectoDeLaRuta } from "../../cargar";
import { Pantalla } from "../../pantalla";

export async function generateMetadata({ params }: PageProps<"/p/[owner]/[repo]/items/[id]">): Promise<Metadata> {
  const { id, repo } = await params;
  return { title: `${id.toUpperCase()} · ${repo} — Repo Hub` };
}

export default async function DetalleProyecto({ params }: PageProps<"/p/[owner]/[repo]/items/[id]">) {
  const { owner, repo, id } = await params;
  const p = await proyectoDeLaRuta(owner, repo);
  const { proyecto, base, editor } = p;
  const itemId = id.toUpperCase();
  if (!proyecto.datos.items.some((i) => i.id === itemId)) notFound();
  return (
    <Pantalla p={p} activa="tablero">
      <Detalle proyecto={proyecto} base={base} id={itemId} editor={editor} />
    </Pantalla>
  );
}
