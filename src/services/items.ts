/** HU-04 · create_item y update_item. */
import "server-only";
import { mensajeCommit, siguienteNumero } from "@/adapters/github/rama-hub";
import { HubError } from "@/domain/errores";
import { escribirItem, leerItem } from "@/domain/markdown";
import { RUTAS } from "@/domain/rutas";
import { aplicarCambios, nuevoItem, type CrearItem } from "@/domain/operaciones";
import type { Cruce, Item } from "@/domain/schemas";
import { solapamientosPlan } from "@/domain/solapamiento";
import { handlesDelEquipo, parsear, registrarActividad, type Contexto } from "./contexto";
import { indexarItem } from "./sincronizacion";

/** Todos los ítems de la rama hub (los inválidos se saltan). */
export async function itemsDelHub(ctx: Contexto): Promise<{ items: Item[]; archivos: string[] }> {
  const archivos = (await ctx.hub.listar(RUTAS.items)).filter((f) => f.nombre.endsWith(".md"));
  const items = await Promise.all(
    archivos.map(async (f) => {
      const a = await ctx.hub.leer(f.ruta);
      try {
        return a ? parsear(a.contenido, a.ruta) : null;
      } catch {
        return null;
      }
    }),
  );
  return { items: items.filter((i): i is Item => i !== null), archivos: archivos.map((f) => f.nombre) };
}

async function validarOwner(ctx: Contexto, owner: string | undefined) {
  if (owner === undefined) return;
  const equipo = await handlesDelEquipo(ctx.proyectoId);
  if (!equipo.includes(owner)) throw new HubError("VALIDATION", `${owner} no es parte del equipo`);
}

export async function createItem(
  ctx: Contexto,
  input: CrearItem,
): Promise<{ id: string; avisos: Cruce[]; sha: string }> {
  await validarOwner(ctx, input.owner);
  // Se valida antes de reservar el ID (un error de entrada no consume números).
  nuevoItem(`${ctx.clave}-1`, input, ctx.actor.miembro);
  const { items, archivos } = await itemsDelHub(ctx);
  const r = await ctx.hub.crearConId({
    primerNumero: siguienteNumero(archivos, ctx.clave),
    ruta: (n) => RUTAS.item(`${ctx.clave}-${n}`),
    generar: (n) => {
      const id = `${ctx.clave}-${n}`;
      return {
        contenido: escribirItem(nuevoItem(id, input, ctx.actor.miembro)),
        mensaje: mensajeCommit("create_item", id, ctx.actor),
      };
    },
  });
  const id = `${ctx.clave}-${r.numero}`;
  // El solapamiento se avisa antes de crear (modal) y queda aceptado al crear.
  const avisos = solapamientosPlan(nuevoItem(id, input, ctx.actor.miembro).modulos, items, id);
  await indexarItem(ctx.proyectoId, leerItem(r.contenido), r.sha);
  await registrarActividad(ctx, { accion: "create_item", descripcion: `creó ${id}`, itemId: id, sha: r.commit });
  return { id, avisos, sha: r.commit };
}

export async function updateItem(
  ctx: Contexto,
  input: { id: string; cambios: unknown },
): Promise<{ id: string; sha: string }> {
  const owner = (input.cambios as { owner?: unknown } | null)?.owner;
  await validarOwner(ctx, typeof owner === "string" ? owner : undefined);
  let antes: Item | null = null;
  const r = await ctx.hub.actualizar(RUTAS.item(input.id), mensajeCommit("update_item", input.id, ctx.actor), (a) => {
    if (!a) throw new HubError("NOT_FOUND", `No existe ${input.id}`);
    antes = parsear(a.contenido, a.ruta);
    return escribirItem(aplicarCambios(antes, input.cambios));
  });
  const previo = antes as Item | null;
  const nuevoEstado = (input.cambios as { estado?: string }).estado;
  const descripcion =
    nuevoEstado && previo && nuevoEstado !== previo.estado
      ? nuevoEstado === "cancelada"
        ? `canceló ${input.id}`
        : `movió ${input.id} a ${nuevoEstado.replace("_", " ")}`
      : `editó ${input.id}`;
  await indexarItem(ctx.proyectoId, leerItem(r.contenido), r.sha);
  await registrarActividad(ctx, { accion: "update_item", descripcion, itemId: input.id, sha: r.commit });
  return { id: input.id, sha: r.commit };
}
