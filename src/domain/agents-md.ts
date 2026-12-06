/**
 * Bloque de Repo Hub en el AGENTS.md de la rama principal. Se reemplaza solo lo
 * que está entre los marcadores; el resto del archivo no se toca.
 */
export const INICIO = "<!-- repo-hub:start -->";
export const FIN = "<!-- repo-hub:end -->";

export function bloqueAgentes(p: { clave: string; urlMcp: string }): string {
  return [
    INICIO,
    "## Repo Hub",
    "",
    `Este repo coordina su trabajo con Repo Hub (clave **${p.clave}**). Antes de empezar una tarea:`,
    "",
    `1. Conecta el MCP de Repo Hub: \`${p.urlMcp}\`.`,
    "2. Llama a `get_onboarding` y luego a `get_item` del ítem en el que vas a trabajar.",
    "3. Toma la tarea con `claim_task` antes de escribir código y márcala con `complete_task` al terminar.",
    `4. Nombra tu rama con el ID del ítem (por ejemplo \`feat/${p.clave}-12-descripcion\`).`,
    "5. Registra las decisiones de diseño con `record_decision`.",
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
