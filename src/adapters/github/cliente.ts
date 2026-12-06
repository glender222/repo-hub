import { Octokit } from "@octokit/rest";

/**
 * Octokit con el token dado. Los 404 son parte del flujo normal (un archivo o una
 * carpeta que todavía no existe), así que no se registran como errores: cada
 * llamada maneja sus errores y la app registra los que importan.
 */
export function octokitCon(token: string) {
  return new Octokit({
    auth: token,
    userAgent: "repo-hub",
    log: { debug: () => {}, info: () => {}, warn: console.warn, error: () => {} },
  });
}
