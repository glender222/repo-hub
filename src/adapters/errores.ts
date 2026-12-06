/** Qué decirle a la persona cuando falla GitHub, OpenAI o una regla propia. */
import { esHubError } from "@/domain/errores";
import { ArchivoInvalido } from "@/domain/markdown";
import { ErrorIA } from "./openai/cliente";

/** Código HTTP de un error de la API de GitHub (RequestError de Octokit). */
export function estadoHttp(e: unknown): number | undefined {
  return typeof e === "object" && e !== null && "status" in e ? Number((e as { status: unknown }).status) : undefined;
}

type ErrorGithub = { response?: { data?: { message?: unknown; errors?: { message?: unknown }[] } } } | null;

/** Mensaje que dio GitHub, con su detalle y sin el link a la documentación que le agrega Octokit. */
export function motivoGithub(e: unknown): string | null {
  const datos = (e as ErrorGithub)?.response?.data;
  if (typeof datos?.message !== "string") return null;
  const detalle = Array.isArray(datos.errors) ? datos.errors.map((x) => x?.message) : [];
  return [datos.message, ...detalle.filter((m) => typeof m === "string")].join(" ").replace(/\s+/g, " ").trim();
}

/** El motivo propio o el que da GitHub (un permiso que falta, una regla de la organización). */
export function explicar(e: unknown): string {
  if (esHubError(e) || e instanceof ErrorIA || e instanceof ArchivoInvalido) return e.message;
  const motivo = motivoGithub(e);
  if (motivo && (estadoHttp(e) ?? 500) < 500) return `GitHub respondió: ${motivo.replace(/\.?$/, ".")}`;
  console.error(e);
  return "GitHub no respondió como esperábamos. Prueba de nuevo en un momento.";
}
