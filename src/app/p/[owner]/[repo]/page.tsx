import type { Metadata } from "next";
import { Tablero } from "@/components/tablero";
import { proyectoDeLaRuta } from "./cargar";
import { Pantalla } from "./pantalla";

export async function generateMetadata({ params }: PageProps<"/p/[owner]/[repo]">): Promise<Metadata> {
  const { repo } = await params;
  return { title: `Tablero · ${repo} — Repo Hub` };
}

export default async function TableroProyecto({ params, searchParams }: PageProps<"/p/[owner]/[repo]">) {
  const { owner, repo } = await params;
  const { canceladas } = await searchParams;
  const p = await proyectoDeLaRuta(owner, repo);
  const { proyecto, base, editor, siguienteId } = p;
  return (
    <Pantalla p={p} activa="tablero">
      <Tablero
        proyecto={proyecto}
        base={base}
        verCanceladas={canceladas === "1"}
        editor={editor}
        siguienteId={siguienteId}
      />
    </Pantalla>
  );
}
