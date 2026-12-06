/**
 * HU-14 · Servidor MCP (transporte Streamable HTTP, sin estado, respuestas JSON).
 * Cada POST trae un mensaje JSON-RPC (o un lote); el token del agente va en
 * Authorization: Bearer rh_…. Sin sesiones: cada llamada se autentica sola.
 */
import "server-only";
import { esHubError } from "@/domain/errores";
import type { NombreTool } from "@/domain/schemas";
import type { Contexto } from "@/services/contexto";
import { listaDeTools, TOOLS } from "./tools";

export const VERSIONES = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"] as const;

type Mensaje = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> };
type Respuesta =
  | { jsonrpc: "2.0"; id: string | number | null; result: unknown }
  | { jsonrpc: "2.0"; id: string | number | null; error: { code: number; message: string; data?: unknown } };

const ok = (id: Mensaje["id"], result: unknown): Respuesta => ({ jsonrpc: "2.0", id: id ?? null, result });
const fallo = (id: Mensaje["id"], code: number, message: string, data?: unknown): Respuesta => ({
  jsonrpc: "2.0",
  id: id ?? null,
  error: { code, message, ...(data === undefined ? {} : { data }) },
});

const INSTRUCCIONES = `Repo Hub coordina el trabajo del equipo en este repo (rama hub).
Antes de codificar: list_items para ver qué hay, get_item para leer tu ítem, claim_task para tomar tu tarea y check_overlap con las rutas que vas a tocar.
Crea la rama con el nombre que get_item da en rama_sugerida (feat/PAY-12-T3-webhook): así queda vinculada sola a la tarea.
Si check_overlap devuelve cruces, avisa a tu humano antes de seguir. Registra con record_decision las decisiones técnicas importantes y marca la tarea como hecha con update_task al terminar.`;

/** Atiende un mensaje JSON-RPC; las notificaciones no tienen respuesta (null). */
export async function atender(m: Mensaje, ctx: () => Promise<Contexto>): Promise<Respuesta | null> {
  const esNotificacion = m.id === undefined;
  if (m.jsonrpc !== "2.0" || typeof m.method !== "string") {
    return esNotificacion ? null : fallo(m.id, -32600, "Mensaje JSON-RPC inválido");
  }
  if (esNotificacion) return null; // notifications/initialized, cancelled…

  switch (m.method) {
    case "initialize": {
      const pedida = String(m.params?.protocolVersion ?? "");
      const version = (VERSIONES as readonly string[]).includes(pedida) ? pedida : VERSIONES[1];
      return ok(m.id, {
        protocolVersion: version,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "repo-hub", title: "Repo Hub", version: "1.0.0" },
        instructions: INSTRUCCIONES,
      });
    }
    case "ping":
      return ok(m.id, {});
    case "tools/list":
      return ok(m.id, { tools: listaDeTools() });
    case "tools/call": {
      const nombre = String(m.params?.name ?? "") as NombreTool;
      const tool = TOOLS[nombre];
      if (!tool) return fallo(m.id, -32602, `Tool desconocida: ${nombre}`);
      try {
        const resultado = await tool.correr(await ctx(), m.params?.arguments ?? {});
        return ok(m.id, {
          content: [{ type: "text", text: JSON.stringify(resultado, null, 2) }],
          structuredContent: resultado,
          isError: false,
        });
      } catch (e) {
        if (!esHubError(e)) throw e;
        const error = e.toJSON();
        return ok(m.id, {
          content: [{ type: "text", text: JSON.stringify(error, null, 2) }],
          structuredContent: error,
          isError: true,
        });
      }
    }
    default:
      return fallo(m.id, -32601, `Método no soportado: ${m.method}`);
  }
}
