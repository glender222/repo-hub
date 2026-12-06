/**
 * Proyecto de la demo (pagos-app) leído desde archivos locales, sin GitHub ni base.
 * Los .md pasan por el mismo parser y los mismos esquemas que la rama hub real.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { leerConfig, leerDecision, leerItem } from "@/domain/markdown";
import { compararIds, construirProyecto, type DatosProyecto, type Proyecto } from "@/domain/vista";
import { ACTIVIDAD, DEMO_AHORA, MIEMBROS, RAMAS, ULTIMA_SYNC } from "./repo";

const HUB = join(process.cwd(), "src/demo/hub/docs/hub");

export function datosDemo(): DatosProyecto {
  const leer = (ruta: string) => readFileSync(join(HUB, ruta), "utf8");
  const items = readdirSync(join(HUB, "items"))
    .filter((f) => f.endsWith(".md"))
    .map((f) => leerItem(leer(`items/${f}`), f))
    .sort((a, b) => compararIds(a.id, b.id));
  const decisiones = readdirSync(join(HUB, "decisions"))
    .filter((f) => f.endsWith(".md"))
    .map((f) => leerDecision(leer(`decisions/${f}`), f));
  return {
    nombre: "pagos-app",
    repo: { owner: "glender222", nombre: "pagos-app" },
    config: leerConfig(leer("config.yml")),
    miembros: MIEMBROS,
    items,
    decisiones,
    ramas: RAMAS,
    actividad: ACTIVIDAD,
    ultimaSync: ULTIMA_SYNC,
    ahora: DEMO_AHORA,
  };
}

export function proyectoDemo(): Proyecto {
  return construirProyecto(datosDemo());
}
