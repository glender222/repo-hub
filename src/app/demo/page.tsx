import type { Metadata } from "next";
import { Shell } from "@/components/shell";
import { Tablero } from "@/components/tablero";
import { proyectoDemo } from "@/demo/cargar";
import { BannerDemo } from "./banner";

export const metadata: Metadata = { title: "Tablero · pagos-app (demo) — Repo Hub" };

export default async function TableroDemo({ searchParams }: PageProps<"/demo">) {
  const { canceladas } = await searchParams;
  const proyecto = proyectoDemo();
  return (
    <Shell proyecto={proyecto} base="/demo" activa="tablero" aviso={<BannerDemo />}>
      <Tablero proyecto={proyecto} base="/demo" verCanceladas={canceladas === "1"} />
    </Shell>
  );
}
