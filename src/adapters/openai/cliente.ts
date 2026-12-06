/** Cliente mínimo de la Responses API de OpenAI con salida estructurada (json_schema estricto). */
const URL_RESPONSES = "https://api.openai.com/v1/responses";

/** Falla del proveedor de IA. El mensaje es para la UI; nunca incluye la clave ni el cuerpo de la respuesta. */
export class ErrorIA extends Error {}

type Respuesta = {
  status?: string;
  output?: { type: string; content?: { type: string; text?: string }[] }[];
};

export async function generarJson(p: {
  apiKey: string;
  modelo: string;
  instrucciones: string;
  entrada: string;
  nombre: string;
  esquema: object;
}): Promise<unknown> {
  let r: Response;
  try {
    r = await fetch(URL_RESPONSES, {
      method: "POST",
      headers: { authorization: `Bearer ${p.apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({
        model: p.modelo,
        instructions: p.instrucciones,
        input: p.entrada,
        text: { format: { type: "json_schema", name: p.nombre, strict: true, schema: p.esquema } },
        store: false,
      }),
      signal: AbortSignal.timeout(90_000),
    });
  } catch {
    throw new ErrorIA("OpenAI no respondió a tiempo. Prueba de nuevo en un momento.");
  }
  if (!r.ok) {
    const cuerpo = (await r.json().catch(() => null)) as { error?: { code?: string; type?: string } } | null;
    console.error("openai", r.status, cuerpo?.error?.code ?? cuerpo?.error?.type ?? "");
    if (r.status === 401 || r.status === 403) throw new ErrorIA("OpenAI rechazó la clave configurada en el servidor.");
    if (r.status === 429) throw new ErrorIA("OpenAI está sin cupo en este momento. Prueba más tarde.");
    throw new ErrorIA("OpenAI no pudo generar el resumen. Prueba de nuevo en un momento.");
  }
  const datos = (await r.json()) as Respuesta;
  const texto = (datos.output ?? [])
    .filter((o) => o.type === "message")
    .flatMap((o) => o.content ?? [])
    .filter((c) => c.type === "output_text")
    .map((c) => c.text ?? "")
    .join("");
  try {
    return JSON.parse(texto);
  } catch {
    throw new ErrorIA("OpenAI devolvió una respuesta incompleta. Prueba de nuevo.");
  }
}
