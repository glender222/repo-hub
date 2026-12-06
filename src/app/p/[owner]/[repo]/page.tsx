import type { Metadata } from "next";
import { Shell } from "@/components/shell";
import { Tablero } from "@/components/tablero";
import { AvisoInvalidos } from "./aviso-invalidos";
import { proyectoDeLaRuta } from "./cargar";

export async function generateMetadata({ params }: PageProps<"/p/[owner]/[repo]">): Promise<Metadata> {
  const { repo } = await params;
  return { title: `Tablero · ${repo} — Repo Hub` };
}

export default async function TableroProyecto({ params, searchParams }: PageProps<"/p/[owner]/[repo]">) {
  const { owner, repo } = await params;
  const { canceladas } = await searchParams;
  const { proyecto, base, invalidos, editor, siguienteId } = await proyectoDeLaRuta(owner, repo);
  return (
    <Shell proyecto={proyecto} base={base} activa="tablero" aviso={<AvisoInvalidos rutas={invalidos} />}>
      <Tablero
        proyecto={proyecto}
        base={base}
        verCanceladas={canceladas === "1"}
        editor={editor}
        siguienteId={siguienteId}
      />
    </Shell>
  );
}
