import type { Metadata } from "next";
import { Ajustes } from "@/components/ajustes";
import { Shell } from "@/components/shell";
import { fechaCorta, haceCuanto, nombreAgente } from "@/domain/vista";
import { hoy } from "@/services/decisiones";
import { URL_MCP } from "@/services/proyectos";
import { misTokens, PRODUCTOS_AGENTE } from "@/services/tokens";
import { AvisoInvalidos } from "../aviso-invalidos";
import { proyectoDeLaRuta } from "../cargar";

export async function generateMetadata({ params }: PageProps<"/p/[owner]/[repo]/ajustes">): Promise<Metadata> {
  const { repo } = await params;
  return { title: `Ajustes · ${repo} — Repo Hub` };
}

export default async function AjustesProyecto({ params }: PageProps<"/p/[owner]/[repo]/ajustes">) {
  const { owner, repo } = await params;
  const { proyecto, base, invalidos, editor, id, plan, sesion } = await proyectoDeLaRuta(owner, repo);
  const ahora = proyecto.datos.ahora;
  const tokens = (await misTokens({ proyectoId: id, miembroId: sesion.user.miembroId })).map((t) => ({
    id: t.id,
    nombre: `${nombreAgente(t.producto, editor.yo)} · ${t.prefijo}…`,
    creado: fechaCorta(hoy(t.creado)),
    ultimoUso: t.ultimoUso ? haceCuanto(t.ultimoUso.toISOString(), ahora) : null,
  }));
  return (
    <Shell proyecto={proyecto} base={base} activa="ajustes" aviso={<AvisoInvalidos rutas={invalidos} />}>
      <Ajustes
        proyecto={proyecto}
        editor={editor}
        plan={plan}
        tokens={tokens}
        productos={PRODUCTOS_AGENTE}
        urlMcp={URL_MCP}
      />
    </Shell>
  );
}
