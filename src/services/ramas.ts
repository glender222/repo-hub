/**
 * HU-11 · Acciones de la bandeja Sin vincular: asignar una rama a un ítem,
 * crear un ítem desde la rama e ignorarla (ramas_ignoradas en config.yml).
 * Cada una es un commit en la rama hub.
 */
import "server-only";
import { estadoHttp, explicar } from "@/adapters/errores";
import { mensajeCommit, RAMA_HUB } from "@/adapters/github/rama-hub";
import { HubError } from "@/domain/errores";
import { escribirConfig, escribirItem, leerConfig, leerItem } from "@/domain/markdown";
import { RUTAS } from "@/domain/rutas";
import { vincularRama } from "@/domain/operaciones";
import { Config } from "@/domain/schemas";
import { parsear, registrarActividad, type Contexto } from "./contexto";
import { createItem, itemsDelHub } from "./items";
import { indexarConfig, indexarItem, sincronizar } from "./sincronizacion";
import type { CrearItem } from "@/domain/operaciones";

export async function linkBranch(ctx: Contexto, input: { item_id: string; rama: string }) {
  const { items } = await itemsDelHub(ctx);
  const otro = items.find((i) => i.id !== input.item_id && i.ramas_vinculadas.includes(input.rama.trim()));
  if (otro) throw new HubError("ALREADY_LINKED", `${input.rama} ya está vinculada a ${otro.id}`, { item_id: otro.id });
  const r = await ctx.hub.actualizar(
    RUTAS.item(input.item_id),
    mensajeCommit("link_branch", `${input.item_id} ${input.rama}`, ctx.actor),
    (a) => {
      if (!a) throw new HubError("NOT_FOUND", `No existe ${input.item_id}`);
      return escribirItem(vincularRama(parsear(a.contenido, a.ruta), input.rama));
    },
  );
  await indexarItem(ctx.proyectoId, leerItem(r.contenido), r.sha);
  await registrarActividad(ctx, {
    accion: "link_branch",
    descripcion: `vinculó ${input.rama} a ${input.item_id}`,
    itemId: input.item_id,
    sha: r.commit,
  });
  return { ok: true as const, sha: r.commit };
}

/** Crear un ítem desde la rama: un solo commit, con la rama ya vinculada. */
export async function createItemFromBranch(ctx: Contexto, input: CrearItem & { rama: string }) {
  const { rama, ...item } = input;
  if (!rama.trim()) throw new HubError("VALIDATION", "Falta el nombre de la rama");
  return createItem(ctx, { ...item, ramas_vinculadas: [rama] });
}

export async function ignoreBranch(ctx: Contexto, input: { rama: string }) {
  const rama = input.rama.trim();
  if (!rama) throw new HubError("VALIDATION", "Falta el nombre de la rama");
  const r = await ctx.hub.actualizar(RUTAS.config, mensajeCommit("ignore_branch", rama, ctx.actor), (a) => {
    const config = leerConfig(a?.contenido ?? `clave: ${ctx.clave}\n`);
    if (config.ramas_ignoradas.includes(rama)) return a!.contenido;
    return escribirConfig({ ...config, ramas_ignoradas: [...config.ramas_ignoradas, rama] });
  });
  await indexarConfig(ctx.proyectoId, leerConfig(r.contenido));
  await registrarActividad(ctx, { accion: "ignore_branch", descripcion: `ignoró la rama ${rama}`, sha: r.commit });
  return { ok: true as const, sha: r.commit };
}

async function exigirRama(ctx: Contexto, rama: string) {
  const { octokit, repo } = ctx.hub;
  if (rama === RAMA_HUB) throw new HubError("VALIDATION", "La rama base no puede ser `hub`: ahí solo está el plan");
  const nombre = await octokit.repos.getBranch({ ...repo, branch: rama }).then(
    (r) => r.data.name,
    (e) => {
      if (estadoHttp(e) === 404) return null;
      throw e;
    },
  );
  if (nombre === rama) return;
  // GitHub redirige el nombre viejo de una rama renombrada.
  const aviso = nombre ? `La rama \`${rama}\` ahora se llama \`${nombre}\`` : `No existe la rama \`${rama}\``;
  throw new HubError("VALIDATION", `${aviso} en \`${repo.owner}/${repo.repo}\``);
}

export type CambiosConfig = {
  rama_base: string;
  ramas_ignoradas: string[];
  archivos_ignorados: string[];
  dias_actividad: number;
};

/**
 * Ajustes · Sincronización (solo el owner). Si cambia la rama base se vuelve a
 * sincronizar: los archivos de cada rama dependen de con cuál se comparan.
 */
export async function updateConfig(ctx: Contexto, input: CambiosConfig) {
  if (!ctx.esOwner) throw new HubError("NOT_ALLOWED", "Solo el owner del proyecto cambia la configuración");
  const limpiar = (xs: string[]) => [...new Set(xs.map((x) => x.trim()).filter(Boolean))];
  const base = input.rama_base.trim();
  let otraBase = false;
  const r = await ctx.hub.actualizar(
    RUTAS.config,
    mensajeCommit("update_config", "config.yml", ctx.actor),
    async (a) => {
      const actual = leerConfig(a?.contenido ?? `clave: ${ctx.clave}\n`);
      otraBase = base !== actual.rama_base;
      if (otraBase && base) await exigirRama(ctx, base);
      const nueva = Config.safeParse({
        ...actual,
        rama_base: base,
        ramas_ignoradas: limpiar(input.ramas_ignoradas),
        archivos_ignorados: limpiar(input.archivos_ignorados),
        dias_actividad: input.dias_actividad,
      });
      if (!nueva.success) {
        throw new HubError(
          "VALIDATION",
          "Revisa los valores: hace falta una rama base y los días son un entero mayor que 0",
          {
            problemas: nueva.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`),
          },
        );
      }
      return escribirConfig(nueva.data);
    },
  );
  await indexarConfig(ctx.proyectoId, leerConfig(r.contenido));
  await registrarActividad(ctx, { accion: "update_config", descripcion: "cambió la configuración", sha: r.commit });
  if (otraBase) {
    await sincronizar(ctx).catch((e) => {
      throw new HubError("CONFLICT", `La configuración quedó guardada, pero la sincronización falló. ${explicar(e)}`);
    });
  }
  return { ok: true as const, sha: r.commit };
}
