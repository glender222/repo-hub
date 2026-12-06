import type { Metadata } from "next";
import { Shell } from "@/components/shell";
import { SinVincular } from "@/components/sin-vincular";
import { AvisoHub } from "../aviso-hub";
import { proyectoDeLaRuta } from "../cargar";

export async function generateMetadata({ params }: PageProps<"/p/[owner]/[repo]/sin-vincular">): Promise<Metadata> {
  const { repo } = await params;
  return { title: `Sin vincular · ${repo} — Repo Hub` };
}

export default async function SinVincularProyecto({
  params,
  searchParams,
}: PageProps<"/p/[owner]/[repo]/sin-vincular">) {
  const { owner, repo } = await params;
  const { crear } = await searchParams;
  const { proyecto, base, invalidos, externas, editor, siguienteId } = await proyectoDeLaRuta(owner, repo);
  return (
    <Shell
      proyecto={proyecto}
      base={base}
      activa="sin-vincular"
      aviso={<AvisoHub invalidos={invalidos} externas={externas} editor={editor} />}
    >
      <SinVincular
        proyecto={proyecto}
        base={base}
        editor={editor}
        seleccionada={typeof crear === "string" ? crear : null}
        siguienteId={siguienteId}
      />
    </Shell>
  );
}
