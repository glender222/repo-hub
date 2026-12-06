import type { Metadata } from "next";
import { Ajustes } from "@/components/ajustes";
import { Shell } from "@/components/shell";
import { proyectoDemo } from "@/demo/cargar";
import { URL_MCP } from "@/domain/agents-md";
import { BannerDemo } from "../banner";

export const metadata: Metadata = { title: "Ajustes · pagos-app (demo) — Repo Hub" };

export default function AjustesDemo() {
  const proyecto = proyectoDemo();
  return (
    <Shell proyecto={proyecto} base="/demo" activa="ajustes" aviso={<BannerDemo />}>
      <Ajustes
        proyecto={proyecto}
        plan="gratis"
        uso={{ proyectos: 1, onboardings: 1 }}
        tokens={[{ id: 1, nombre: "cursor-clara", creado: "2 dic", ultimoUso: "hace 3 h" }]}
        productos={["Claude Code", "Cursor", "Codex", "Otro"]}
        urlMcp={URL_MCP}
      />
    </Shell>
  );
}
