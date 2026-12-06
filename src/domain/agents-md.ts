/**
 * Bloque de Repo Hub en el AGENTS.md de la rama principal. Se reemplaza solo lo
 * que está entre los marcadores; el resto del archivo no se toca.
 */
export const URL_MCP = "https://repo-hub.glendervargas.me/api/mcp";
export const INICIO = "<!-- repo-hub:start -->";
export const FIN = "<!-- repo-hub:end -->";

export function bloqueAgentes(p: { clave: string; urlMcp: string }): string {
  return [
    INICIO,
    "## Repo Hub",
    "",
    `Este repo coordina su trabajo con Repo Hub (clave **${p.clave}**). Antes de escribir código:`,
    "",
    `1. Conecta el MCP de Repo Hub: \`${p.urlMcp}\`.`,
    "2. Mira en qué se está trabajando con `list_items` y lee tu ítem con `get_item`.",
    "3. Toma tu tarea con `claim_task`.",
    "4. Crea la rama con el nombre que `get_item` da en `rama_sugerida` " +
      `(por ejemplo \`feat/${p.clave}-12-T3-webhook\`). Así queda vinculada sola a la tarea.`,
    "5. Pasa a `check_overlap` las rutas que vas a cambiar. Si devuelve un cruce, avisa antes de seguir.",
    "",
    "Mientras trabajas, registra las decisiones de diseño con `record_decision`. " +
      "Al terminar, marca la tarea como hecha con `update_task`.",
    "",
    "No edites a mano la rama `hub`: la escribe Repo Hub, un commit por acción.",
    FIN,
  ].join("\n");
}

/** Inserta o reemplaza el bloque. Idempotente: aplicarlo dos veces da lo mismo. */
export function conBloque(actual: string | null, bloque: string): string {
  if (actual === null || actual.trim() === "") return `${bloque}\n`;
  const i = actual.indexOf(INICIO);
  const f = actual.indexOf(FIN, i);
  if (i !== -1 && f !== -1) return actual.slice(0, i) + bloque + actual.slice(f + FIN.length);
  return `${actual.replace(/\s*$/, "")}\n\n${bloque}\n`;
}
