/**
 * Cruces: trabajo que entra en módulos de otro ítem sin estar planificado.
 * Deterministas y explicables (cada cruce dice su motivo); sin IA.
 *
 * La misma función se usa en la sincronización, en el modal de nuevo ítem,
 * en la bandeja Sin vincular y en la tool check_overlap.
 */
import { archivosEn, coincideGlob, modulosSeSolapan, modulosTocados } from "./modulos";
import { ESTADOS_ACTIVOS, type Config, type Cruce, type Item } from "./schemas";

export type RamaParaCruces = {
  nombre: string;
  archivos: readonly string[];
  /** Ítem al que está vinculada (o null si no tiene). */
  item: string | null;
  /** Para el motivo: "de Clara". */
  autor?: string;
};

const activo = (i: Pick<Item, "estado">) => ESTADOS_ACTIVOS.includes(i.estado);

function lista(ids: string[]) {
  return ids.length <= 1 ? (ids[0] ?? "") : `${ids.slice(0, -1).join(", ")} y ${ids.at(-1)}`;
}

/**
 * Cruces de una rama con los ítems activos.
 * - Rama sin ítem que toca módulos de un ítem activo → sin_item.
 * - Rama de un ítem que toca módulos que su ítem no declaró y otro activo sí → fuera_del_plan.
 * - Un archivo dentro de un módulo que declara el propio ítem de la rama nunca
 *   genera alerta, aunque otro ítem también lo declare (solapamiento aceptado).
 */
export function crucesDeRama(
  rama: RamaParaCruces,
  items: readonly Item[],
  config: Pick<Config, "archivos_ignorados">,
): Cruce[] {
  const ignorado = coincideGlob(config.archivos_ignorados);
  let archivos = rama.archivos.filter((a) => !ignorado(a));
  const propio = rama.item ? items.find((i) => i.id === rama.item) : undefined;
  if (propio) archivos = archivos.filter((a) => archivosEn([a], propio.modulos).length === 0);
  if (archivos.length === 0) return [];

  const cruces: Cruce[] = [];
  for (const otro of items) {
    if (otro.id === rama.item || !activo(otro)) continue;
    const modulos = modulosTocados(archivos, otro.modulos);
    if (modulos.length === 0) continue;
    const tocados = archivosEn(archivos, modulos);
    const quien = rama.autor ? `, de ${rama.autor}` : "";
    const motivo = propio
      ? `${rama.nombre} (${propio.id}${quien}) toca ${modulos.join(", ")}, que ${propio.id} no declaró y es módulo de ${otro.id}`
      : `${rama.nombre} (sin ítem${quien}) toca ${modulos.join(", ")}, módulo de ${otro.id}`;
    cruces.push({
      tipo: propio ? "fuera_del_plan" : "sin_item",
      rama: rama.nombre,
      item_afectado: otro.id,
      modulos,
      archivos: tocados,
      motivo,
    });
  }
  return cruces;
}

/** Cruces de todas las ramas. */
export function calcularCruces(
  ramas: readonly RamaParaCruces[],
  items: readonly Item[],
  config: Pick<Config, "archivos_ignorados">,
): Cruce[] {
  return ramas.flatMap((r) => crucesDeRama(r, items, config));
}

/**
 * Avisos al planificar (create_item): módulos del nuevo ítem que ya declaran
 * otros ítems activos. Sin rama y sin archivos.
 */
export function solapamientosPlan(modulos: readonly string[], items: readonly Item[], excluir?: string): Cruce[] {
  const cruces: Cruce[] = [];
  for (const otro of items) {
    if (otro.id === excluir || !activo(otro)) continue;
    const compartidos = otro.modulos.filter((m) => modulos.some((n) => modulosSeSolapan(m, n)));
    if (compartidos.length === 0) continue;
    cruces.push({
      tipo: "solapamiento_plan",
      item_afectado: otro.id,
      modulos: compartidos,
      archivos: [],
      motivo: `${compartidos.join(", ")} ya ${compartidos.length === 1 ? "es módulo" : "son módulos"} de ${otro.id} (${otro.titulo})`,
    });
  }
  return cruces;
}

/** Agrupa los cruces por rama para mostrarlos como un solo aviso. */
export function agruparPorRama(cruces: readonly Cruce[]) {
  const grupos = new Map<
    string,
    { rama: string; tipo: Cruce["tipo"]; modulos: string[]; archivos: string[]; items: string[] }
  >();
  for (const c of cruces) {
    if (!c.rama) continue;
    const g = grupos.get(c.rama) ?? { rama: c.rama, tipo: c.tipo, modulos: [], archivos: [], items: [] };
    for (const m of c.modulos) if (!g.modulos.includes(m)) g.modulos.push(m);
    for (const a of c.archivos) if (!g.archivos.includes(a)) g.archivos.push(a);
    if (!g.items.includes(c.item_afectado)) g.items.push(c.item_afectado);
    grupos.set(c.rama, g);
  }
  return [...grupos.values()].map((g) => ({ ...g, itemsTexto: lista(g.items) }));
}
