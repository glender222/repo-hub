import type { Metadata } from "next";
import { Ajustes } from "@/components/ajustes";
import { fechaCorta, haceCuanto, nombreAgente } from "@/domain/vista";
import { hoy } from "@/services/decisiones";
import { onboardingsDelMes, proyectosGratisDe } from "@/services/planes";
import { URL_MCP } from "@/domain/agents-md";
import { misTokens, PRODUCTOS_AGENTE } from "@/services/tokens";
import { proyectoDeLaRuta } from "../cargar";
import { Pantalla } from "../pantalla";

export async function generateMetadata({ params }: PageProps<"/p/[owner]/[repo]/ajustes">): Promise<Metadata> {
  const { repo } = await params;
  return { title: `Ajustes · ${repo} — Repo Hub` };
}

export default async function AjustesProyecto({ params }: PageProps<"/p/[owner]/[repo]/ajustes">) {
  const { owner, repo } = await params;
  const p = await proyectoDeLaRuta(owner, repo);
  const { proyecto, editor, id, ownerId, plan, sesion } = p;
  const ahora = proyecto.datos.ahora;
  const tokens = (await misTokens({ proyectoId: id, miembroId: sesion.user.miembroId })).map((t) => ({
    id: t.id,
    nombre: `${nombreAgente(t.producto, editor.yo)} · ${t.prefijo}…`,
    creado: fechaCorta(hoy(t.creado)),
    ultimoUso: t.ultimoUso ? haceCuanto(t.ultimoUso.toISOString(), ahora) : null,
  }));
  const uso = {
    proyectos: await proyectosGratisDe(ownerId),
    onboardings: await onboardingsDelMes(id),
  };
  return (
    <Pantalla p={p} activa="ajustes">
      <Ajustes
        proyecto={proyecto}
        editor={editor}
        plan={plan}
        uso={uso}
        tokens={tokens}
        productos={PRODUCTOS_AGENTE}
        urlMcp={URL_MCP}
      />
    </Pantalla>
  );
}
