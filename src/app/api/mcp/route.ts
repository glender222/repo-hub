/** HU-14 · Endpoint MCP: POST JSON-RPC con Authorization: Bearer rh_… */
import { esHubError } from "@/domain/errores";
import { atender } from "@/mcp/servidor";
import type { Contexto } from "@/services/contexto";
import { contextoDeToken } from "@/services/tokens";

export const dynamic = "force-dynamic";

const json = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });

export async function POST(req: Request) {
  let cuerpo: unknown;
  try {
    cuerpo = await req.json();
  } catch {
    return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "JSON inválido" } }, 400);
  }

  // Sin token válido no se atiende nada (ni initialize): el cliente lo ve al conectar.
  const bearer =
    req.headers
      .get("authorization")
      ?.match(/^Bearer\s+(.+)$/i)?.[1]
      ?.trim() ?? null;
  let ctx: Contexto;
  try {
    ctx = await contextoDeToken(bearer);
  } catch (e) {
    if (esHubError(e))
      return json({ jsonrpc: "2.0", id: null, error: { code: -32001, message: e.message, data: e.toJSON() } }, 401);
    throw e;
  }

  const lote = Array.isArray(cuerpo);
  const mensajes = (lote ? cuerpo : [cuerpo]) as Parameters<typeof atender>[0][];
  try {
    const respuestas = (await Promise.all(mensajes.map((m) => atender(m, async () => ctx)))).filter((r) => r !== null);
    if (respuestas.length === 0) return new Response(null, { status: 202 });
    return json(lote ? respuestas : respuestas[0]);
  } catch (e) {
    console.error("mcp", e);
    return json({ jsonrpc: "2.0", id: null, error: { code: -32603, message: "Error interno; prueba de nuevo" } }, 500);
  }
}

/** Sin SSE: este servidor no envía mensajes por iniciativa propia. */
export function GET() {
  return new Response(null, { status: 405, headers: { allow: "POST" } });
}

export function DELETE() {
  return new Response(null, { status: 405, headers: { allow: "POST" } });
}
