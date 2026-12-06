/**
 * Los repos de la cuenta de prueba. La app construida y los tests corren en procesos
 * distintos, así que cada uno arma los suyos con esta misma función.
 */
import { creacionDeRepos, githubFalso } from "../github-falso";

export function reposDePrueba() {
  const pagos = githubFalso();
  // Con master protegida, público, con trabajo en marcha y una rama que no tiene historia en común.
  const legado = githubFalso("glender222", "api-legado", { principal: "master" });
  legado.info.private = false;
  legado.protegidas.add("master");
  legado.poner("README.md", "x", "develop");
  const fecha = new Date().toISOString();
  legado.ramaTrabajo("feat/login", { autor: "ana", archivos: ["src/login.ts"], fecha });
  legado.ramaTrabajo("gh-pages", { autor: "ana", archivos: ["index.html"], fecha });
  legado.huerfanas.add("gh-pages");
  // Usa el nombre "hub" para otra cosa.
  const sitio = githubFalso("glender222", "sitio");
  sitio.poner("index.html", "x");
  // Su plan compara con una rama que ya no existe.
  const sinBase = githubFalso("glender222", "sin-base");
  sinBase.poner("docs/hub/config.yml", "clave: SIN\nrama_base: develop\n");

  const todos = [pagos, legado, sitio, sinBase];
  pagos.cuenta.push(...[legado, sitio, sinBase].flatMap((r) => r.cuenta));
  return { pagos, handlers: [...todos.flatMap((r) => r.handlers), ...creacionDeRepos(pagos).handlers] };
}
