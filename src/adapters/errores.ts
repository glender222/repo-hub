/** Qué decirle a la persona cuando falla GitHub, OpenAI o una regla propia. */
import { esHubError } from "@/domain/errores";
import { ArchivoInvalido } from "@/domain/markdown";
import { ErrorIA } from "./openai/cliente";

/** Código HTTP de un error de la API de GitHub (RequestError de Octokit). */
export function estadoHttp(e: unknown): number | undefined {
  return typeof e === "object" && e !== null && "status" in e ? Number((e as { status: unknown }).status) : undefined;
}

/** Mensaje que dio GitHub, sin el link a la documentación que le agrega Octokit. */
export function motivoGithub(e: unknown): string | null {
  const m = (e as { response?: { data?: { message?: unknown } } } | null)?.response?.data?.message;
  return typeof m === "string" ? m.replace(/\s+/g, " ").trim() : null;
}

/** El motivo propio o el que da GitHub (un permiso que falta, una regla de la organización). */
export function explicar(e: unknown): string {
  if (esHubError(e) || e instanceof ErrorIA || e instanceof ArchivoInvalido) return e.message;
  const motivo = motivoGithub(e);
  if (motivo && (estadoHttp(e) ?? 500) < 500) return `GitHub respondió: ${motivo.replace(/\.?$/, ".")}`;
  console.error(e);
  return "GitHub no respondió como esperábamos. Prueba de nuevo en un momento.";
}
