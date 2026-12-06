/**
 * HU-14 · Tools de lectura del MCP: list_items, get_item y check_overlap.
 * Leen el mismo índice que el tablero (cargarProyecto).
 */
import "server-only";
import { eq } from "drizzle-orm";
import { getDb } from "@/adapters/db/client";
import { proyectos } from "@/adapters/db/schema";
import { crucesDeRama } from "@/domain/cruces";
import { HubError } from "@/domain/errores";
import { normalizarRuta } from "@/domain/rutas";
import { toolInputs } from "@/domain/schemas";
import { getItemSalida, tablero, tareasVista } from "@/domain/vista";
import type { Contexto } from "./contexto";
import { cargarProyecto } from "./lectura";

function entrada<T>(
  schema: {
    safeParse: (
      x: unknown,
    ) => { success: true; data: T } | { success: false; error: { issues: { path: PropertyKey[]; message: string }[] } };
  },
  input: unknown,
): T {
  const r = schema.safeParse(input ?? {});
  if (!r.success) {
    throw new HubError("VALIDATION", "Entrada inválida", {
      problemas: r.error.issues.map((i) => `${i.path.join(".") || "(raíz)"}: ${i.message}`),
    });
  }
  return r.data;
}

async function proyectoDe(ctx: Contexto) {
  const [p] = await getDb()
    .select({ owner: proyectos.repoOwner, repo: proyectos.repoNombre })
    .from(proyectos)
    .where(eq(proyectos.id, ctx.proyectoId));
  const c = p && (await cargarProyecto(p.owner, p.repo, { id: ctx.miembroId, handle: ctx.actor.miembro }));
  if (!c) throw new HubError("UNAUTHORIZED", "Ya no perteneces a este proyecto");
  // Un plan vacío le diría al agente que nadie está trabajando en nada.
  if (c.errorSync) throw new HubError("CONFLICT", `El proyecto todavía no se pudo sincronizar. ${c.errorSync}`);
  return c.proyecto;
}

export async function listItems(ctx: Contexto, input: unknown) {
  const { estado } = entrada(toolInputs.list_items, input);
  const p = await proyectoDe(ctx);
  const resumen = new Map(
    [...tablero(p).columnas.flatMap((c) => c.items), ...tablero(p).canceladas].map((i) => [i.id, i]),
  );
  const items = p.datos.items
    .filter((i) => (estado ? i.estado === estado : i.estado !== "cancelada"))
    .map((i) => ({
      id: i.id,
      titulo: i.titulo,
      tipo: i.tipo,
      estado: i.estado,
      owner: i.owner,
      modulos: i.modulos,
      tareas_libres: tareasVista(p, i)
        .filter((t) => t.estado === "libre")
        .map((t) => ({ id: t.id, titulo: t.titulo })),
      tareas: resumen.get(i.id)?.resumen ?? null,
      con_cruce: resumen.get(i.id)?.conCruce ?? false,
    }));
  return { items, ultima_sync: p.datos.ultimaSync };
}

export async function getItem(ctx: Contexto, input: unknown) {
  const { id } = entrada(toolInputs.get_item, input);
  const p = await proyectoDe(ctx);
  const item = getItemSalida(p, id.toUpperCase());
  if (!item) throw new HubError("NOT_FOUND", `No existe ${id}`);
  return item;
}

/**
 * ¿Estos archivos (los que voy a tocar) cruzan el trabajo de otro ítem activo?
 * Misma regla que en la sincronización: con item_id, los módulos de ese ítem no alertan.
 */
export async function checkOverlap(ctx: Contexto, input: unknown) {
  const { paths, item_id } = entrada(toolInputs.check_overlap, input);
  const p = await proyectoDe(ctx);
  const id = item_id?.toUpperCase();
  if (id && !p.datos.items.some((i) => i.id === id)) throw new HubError("VALIDATION", `No existe ${item_id}`);
  const cruces = crucesDeRama(
    {
      nombre: "cambios locales",
      archivos: [...new Set(paths.map(normalizarRuta))],
      item: id ?? null,
      autor: p.miembro(ctx.actor.miembro).nombre,
    },
    p.datos.items,
    p.datos.config,
  );
  return { cruces };
}
