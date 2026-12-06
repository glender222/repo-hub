/**
 * Solapamiento de plan: módulos de un ítem nuevo o editado que ya están en
 * otro ítem activo. Sin dependencias de servidor (lo usa el modal).
 */
import { modulosSeSolapan } from "./rutas";
import { ESTADOS_ACTIVOS, type Cruce, type Item } from "./schemas";

const activo = (i: Pick<Item, "estado">) => (ESTADOS_ACTIVOS as readonly string[]).includes(i.estado);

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
