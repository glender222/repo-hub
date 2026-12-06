/** Un proyecto real en la base de las pantallas, con los datos de la demo del README. */
import { githubFalso } from "../github-falso";
import { server, tokenCifrado } from "./navegador";
import { createItem } from "@/services/items";
import { contextoDe } from "@/services/contexto";
import { registrarIngreso } from "@/services/miembros";
import { crearProyecto } from "@/services/proyectos";

/**
 * `glender222/pagos-app` con PAY-1 (dos tareas) y una rama sin ítem. Escribe con
 * los mismos servicios que la app, contra un GitHub falso.
 */
export async function proyectoReal() {
  const gh = githubFalso();
  server.use(...gh.handlers);
  const ahora = new Date().toISOString();
  gh.ramaTrabajo("hotfix/checkout-fix", { autor: "glender222", archivos: ["src/checkout/form.ts"], fecha: ahora });
  const owner = await registrarIngreso({ githubId: 1, handle: "glender222", nombre: "Glender", avatarUrl: null });
  await crearProyecto({
    miembro: owner,
    repo: "glender222/pagos-app",
    clave: "PAY",
    plan: "gratis",
    tokenCifrado: tokenCifrado(),
  });
  await createItem(await contextoDe("glender222", "pagos-app", owner, "ui"), {
    titulo: "Pagos con Yape",
    tipo: "feature",
    modulos: ["src/payments"],
    tareas: [{ titulo: "API de cobro" }, { titulo: "Pantalla de pago", depende_de: "T1" }],
  });
  return { gh, owner, base: "/p/glender222/pagos-app" };
}
