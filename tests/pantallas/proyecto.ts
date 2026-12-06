/** Un proyecto real en la base de las pantallas, escrito con los mismos servicios que la app. */
import { sql } from "drizzle-orm";
import { getDb } from "@/adapters/db/client";
import { contextoDe } from "@/services/contexto";
import { recordDecision } from "@/services/decisiones";
import { createItem } from "@/services/items";
import { registrarIngreso } from "@/services/miembros";
import { crearProyecto } from "@/services/proyectos";
import { sincronizar } from "@/services/sincronizacion";
import { claimTask } from "@/services/tareas";
import { server, tokenCifrado } from "./navegador";
import { reposDePrueba } from "./repos";

export const REPO = "https://github.com/glender222/pagos-app";

/**
 * Base vacía y `glender222/pagos-app` con PAY-1: T1 tomada y con rama, T2 bloqueada,
 * T3 libre y una decisión. Además, una rama sin ítem que cruza con PAY-1 y un
 * archivo inválido que alguien subió a la rama hub por fuera de Repo Hub.
 */
export async function proyectoReal() {
  await getDb().execute(sql`truncate miembros, proyectos restart identity cascade`);
  const { pagos: gh, handlers } = reposDePrueba();
  server.use(...handlers);
  const owner = await registrarIngreso({ githubId: 1, handle: "glender222", nombre: "Glender", avatarUrl: null });
  await crearProyecto({
    miembro: owner,
    repo: "glender222/pagos-app",
    clave: "PAY",
    plan: "gratis",
    tokenCifrado: tokenCifrado(),
  });
  const ctx = await contextoDe("glender222", "pagos-app", owner, "ui");
  await createItem(ctx, {
    titulo: "Pagos con Yape",
    tipo: "feature",
    modulos: ["src/payments"],
    tareas: [{ titulo: "API de cobro" }, { titulo: "Pantalla de pago", depende_de: "T1" }, { titulo: "Webhook" }],
  });
  await claimTask(ctx, { item_id: "PAY-1", task_id: "T1" });
  await recordDecision(ctx, { item_id: "PAY-1", titulo: "Usar webhooks", contexto: "Yape avisa", decision: "Esperar" });

  const fecha = new Date().toISOString();
  const autor = "glender222";
  gh.ramaTrabajo("feat/PAY-1-T1-api-de-cobro", { autor, fecha, archivos: ["src/payments/yape.ts"] });
  gh.ramaTrabajo("hotfix/checkout-fix", { autor, fecha, archivos: ["src/payments/total.ts"] });
  const externo = gh.editarFuera("ana", { "docs/hub/items/PAY-2.md": "---\nid: PAY-2\nestado: inventado\n---\n" });
  await sincronizar(ctx);
  return { gh, owner, externo, base: "/p/glender222/pagos-app" };
}
