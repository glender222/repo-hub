import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Detalle } from "@/components/detalle";
import { Shell } from "@/components/shell";
import { proyectoDemo } from "@/demo/cargar";
import { BannerDemo } from "../../banner";

export async function generateMetadata({ params }: PageProps<"/demo/items/[id]">): Promise<Metadata> {
  const { id } = await params;
  return { title: `${id.toUpperCase()} · pagos-app (demo) — Repo Hub` };
}

export default async function DetalleDemo({ params }: PageProps<"/demo/items/[id]">) {
  const { id } = await params;
  const proyecto = proyectoDemo();
  const itemId = id.toUpperCase();
  if (!proyecto.datos.items.some((i) => i.id === itemId)) notFound();
  return (
    <Shell proyecto={proyecto} base="/demo" activa="tablero" aviso={<BannerDemo />}>
      <Detalle proyecto={proyecto} base="/demo" id={itemId} />
    </Shell>
  );
}
