/**
 * Contratos de Repo Hub: única fuente de verdad.
 *
 * De aquí salen los tipos de TypeScript, la validación de los `.md` de la rama
 * hub y los parámetros de las tools del MCP. Ver "Repo Hub Contratos" en las
 * notas del proyecto.
 */
import { z } from "zod";

// ---------------------------------------------------------------------------
// Primitivos
// ---------------------------------------------------------------------------

/** Clave del proyecto: "PAY". */
export const Clave = z
  .string()
  .regex(/^[A-Z][A-Z0-9]{1,9}$/, "La clave usa de 2 a 10 mayúsculas o dígitos y empieza con letra");

/** ID de ítem: clave + número, p. ej. "PAY-12". Nunca se reutiliza. */
export const ItemId = z.string().regex(/^[A-Z][A-Z0-9]{1,9}-[1-9]\d*$/, 'El ID de ítem tiene la forma "PAY-12"');

/** ID de decisión: "DEC-3". */
export const DecisionId = z.string().regex(/^DEC-[1-9]\d*$/, 'El ID de decisión tiene la forma "DEC-3"');

/** ID de tarea, único dentro del ítem: "T1". */
export const TareaId = z.string().regex(/^T[1-9]\d*$/, 'El ID de tarea tiene la forma "T1"');

/** Handle de GitHub. */
export const Handle = z.string().regex(/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/, "Handle de GitHub inválido");

/**
 * Módulo: carpeta del repo, relativa a la raíz, sin barra inicial ni final y
 * sin "..". Un archivo pertenece al módulo si es igual a él o empieza con
 * "<modulo>/".
 */
export const Modulo = z
  .string()
  .min(1)
  .refine((m) => !m.startsWith("/") && !m.endsWith("/"), "El módulo no lleva barra inicial ni final")
  .refine((m) => !m.split("/").some((s) => s === ".." || s === "." || s === ""), "Ruta de módulo inválida");

/** Fecha AAAA-MM-DD. */
export const Fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "La fecha usa el formato AAAA-MM-DD");

const Texto = z.string().trim().min(1);

// ---------------------------------------------------------------------------
// Archivos de la rama hub
// ---------------------------------------------------------------------------

export const TIPOS_ITEM = ["feature", "bug", "refactor", "chore"] as const;
export const TipoItem = z.enum(TIPOS_ITEM);

export const ESTADOS_ITEM = ["propuesta", "en_curso", "en_review", "hecha", "cancelada"] as const;
export const EstadoItem = z.enum(ESTADOS_ITEM);

/** Estados en los que un ítem cuenta para cruces y solapamientos. */
export const ESTADOS_ACTIVOS: readonly EstadoItem[] = ["propuesta", "en_curso", "en_review"];

export const Tarea = z.strictObject({
  id: TareaId,
  titulo: Texto,
  asignado: Handle.nullable(),
  hecha: z.boolean(),
  depende_de: TareaId.nullable(),
});
// libre, tomada y bloqueada se calculan; no se guardan (ver domain/estados.ts)

/**
 * Reglas de `depende_de` dentro de un ítem: IDs únicos, la dependencia existe
 * en el mismo ítem, no apunta a sí misma y no hay ciclos.
 * Devuelve los problemas encontrados (vacío si todo está bien).
 */
export function problemasDeDependencias(tareas: readonly Pick<Tarea, "id" | "depende_de">[]): string[] {
  const problemas: string[] = [];
  const ids = new Set<string>();
  for (const t of tareas) {
    if (ids.has(t.id)) problemas.push(`La tarea ${t.id} está repetida`);
    ids.add(t.id);
  }
  const dep = new Map(tareas.map((t) => [t.id, t.depende_de]));
  for (const t of tareas) {
    if (t.depende_de === null) continue;
    if (t.depende_de === t.id) problemas.push(`La tarea ${t.id} no puede depender de sí misma`);
    else if (!ids.has(t.depende_de))
      problemas.push(`La tarea ${t.id} depende de ${t.depende_de}, que no existe en el ítem`);
  }
  // Ciclos: como cada tarea tiene a lo sumo una dependencia, basta seguir la cadena.
  const enCiclo = new Set<string>();
  for (const t of tareas) {
    const vistos = new Set<string>([t.id]);
    let actual = dep.get(t.id) ?? null;
    while (actual !== null && ids.has(actual) && actual !== t.id) {
      if (vistos.has(actual)) break; // ciclo que no pasa por t: se reporta desde sus miembros
      vistos.add(actual);
      actual = dep.get(actual) ?? null;
    }
    if (actual === t.id && dep.get(t.id) !== t.id) enCiclo.add(t.id);
  }
  if (enCiclo.size > 0) problemas.push(`Las dependencias forman un ciclo: ${[...enCiclo].sort().join(", ")}`);
  return problemas;
}

export const Item = z
  .strictObject({
    id: ItemId,
    tipo: TipoItem,
    titulo: Texto,
    estado: EstadoItem,
    owner: Handle,
    modulos: z.array(Modulo),
    tareas: z.array(Tarea),
    ramas_vinculadas: z.array(z.string().min(1)),
    descripcion: z.string(),
  })
  .superRefine((item, ctx) => {
    for (const problema of problemasDeDependencias(item.tareas)) {
      ctx.addIssue({ code: "custom", path: ["tareas"], message: problema });
    }
  });

export const Decision = z.strictObject({
  id: DecisionId,
  item: ItemId, // la relación ítem-decisión vive solo aquí
  titulo: Texto,
  autor: Handle,
  fecha: Fecha,
  contexto: Texto,
  decision: Texto,
});

export const Config = z.strictObject({
  clave: Clave,
  rama_base: z.string().min(1).default("main"),
  ramas_ignoradas: z.array(z.string().min(1)).default([]), // globs (picomatch)
  archivos_ignorados: z.array(z.string().min(1)).default([]), // globs (picomatch)
  dias_actividad: z.number().int().positive().default(30),
});

// ---------------------------------------------------------------------------
// Cruces y alertas
// ---------------------------------------------------------------------------

export const TIPOS_CRUCE = ["sin_item", "fuera_del_plan", "solapamiento_plan"] as const;

/**
 * Salida de la función de cruces.
 * - sin_item: una rama sin ítem toca módulos de un ítem activo.
 * - fuera_del_plan: la rama de un ítem toca módulos que su ítem no declaró y otro sí.
 * - solapamiento_plan: aviso al planificar (create_item); sin rama y con archivos vacío.
 * Un archivo dentro de un módulo que declara el propio ítem de la rama nunca
 * genera alerta, aunque otro ítem también lo declare (solapamiento aceptado).
 */
export const Cruce = z
  .strictObject({
    tipo: z.enum(TIPOS_CRUCE),
    rama: z.string().min(1).optional(),
    item_afectado: ItemId,
    modulos: z.array(Modulo).min(1),
    archivos: z.array(z.string().min(1)),
    motivo: Texto,
  })
  .superRefine((c, ctx) => {
    if (c.tipo === "solapamiento_plan") {
      if (c.rama !== undefined)
        ctx.addIssue({ code: "custom", path: ["rama"], message: "solapamiento_plan no lleva rama" });
      if (c.archivos.length > 0)
        ctx.addIssue({ code: "custom", path: ["archivos"], message: "solapamiento_plan no lleva archivos" });
    } else if (c.rama === undefined) {
      ctx.addIssue({ code: "custom", path: ["rama"], message: `${c.tipo} necesita la rama` });
    }
  });

export const Alerta = z
  .strictObject({
    id: z.string().min(1),
    tipo: z.enum(["cruce", "edicion_externa"]),
    estado: z.enum(["abierta", "resuelta", "descartada"]),
    cruce: Cruce.optional(),
    commit: z
      .strictObject({ sha: z.string().min(7), autor: z.string().min(1), archivos: z.array(z.string().min(1)) })
      .optional(),
    creada: z.iso.datetime({ offset: true }),
  })
  .superRefine((a, ctx) => {
    if (a.tipo === "cruce" && !a.cruce)
      ctx.addIssue({ code: "custom", path: ["cruce"], message: "Una alerta de cruce lleva el cruce" });
    if (a.tipo === "edicion_externa" && !a.commit)
      ctx.addIssue({ code: "custom", path: ["commit"], message: "Una alerta de edición externa lleva el commit" });
  });

/**
 * Clave con la que se recuerda un descarte: (tipo, rama o sha, item_afectado).
 * Si la causa reaparece con la misma clave, la alerta no se vuelve a abrir.
 */
export function claveDeAlerta(a: Pick<Alerta, "tipo" | "cruce" | "commit">): string {
  const origen = a.tipo === "cruce" ? (a.cruce?.rama ?? "") : (a.commit?.sha ?? "");
  return [a.tipo, origen, a.cruce?.item_afectado ?? ""].join("|");
}

// ---------------------------------------------------------------------------
// Onboarding (salida del LLM)
// ---------------------------------------------------------------------------

export const Onboarding = z.strictObject({
  que_se_construye: z.array(z.strictObject({ item_id: ItemId, resumen: Texto })),
  decisiones: z.array(z.strictObject({ decision_id: DecisionId, por_que_importa: Texto })),
  a_quien_preguntar: z.array(z.strictObject({ modulo: Modulo, miembro: Handle })),
  por_donde_empezar: z.array(z.strictObject({ texto: Texto, item_id: ItemId.optional() })),
});

// ---------------------------------------------------------------------------
// Errores
// ---------------------------------------------------------------------------

export const CODIGOS_ERROR = [
  "UNAUTHORIZED",
  "CONFLICT",
  "NOT_FOUND",
  "VALIDATION",
  "TASK_TAKEN",
  "TASK_BLOCKED",
  "NOT_ALLOWED",
  "ALREADY_LINKED",
] as const;
export const CodigoError = z.enum(CODIGOS_ERROR);

export const ErrorHub = z.strictObject({
  code: CodigoError,
  message: z.string(),
  detalle: z.unknown().optional(),
});

// ---------------------------------------------------------------------------
// Entradas de las tools del MCP (y de los servicios que comparten con la UI)
// ---------------------------------------------------------------------------

export const TareaNueva = z.strictObject({
  titulo: Texto,
  depende_de: TareaId.nullable().optional(),
});

/** Campos que `update_item` puede cambiar. id, tareas y ramas_vinculadas no. */
export const CAMPOS_EDITABLES_ITEM = ["titulo", "tipo", "estado", "owner", "modulos", "descripcion"] as const;

export const CambiosItem = z
  .strictObject({
    titulo: Texto.optional(),
    tipo: TipoItem.optional(),
    estado: EstadoItem.optional(),
    owner: Handle.optional(),
    modulos: z.array(Modulo).optional(),
    descripcion: z.string().optional(),
  })
  .refine((c) => Object.keys(c).length > 0, "cambios no puede estar vacío");

export const toolInputs = {
  list_items: z.strictObject({ estado: EstadoItem.optional() }),
  get_item: z.strictObject({ id: ItemId }),
  check_overlap: z.strictObject({ paths: z.array(z.string().min(1)).min(1), item_id: ItemId.optional() }),
  create_item: z.strictObject({
    titulo: Texto,
    tipo: TipoItem,
    modulos: z.array(Modulo).min(1),
    tareas: z.array(TareaNueva).optional(),
    owner: Handle.optional(),
  }),
  update_item: z.strictObject({ id: ItemId, cambios: CambiosItem }),
  create_task: z.strictObject({ item_id: ItemId, titulo: Texto, depende_de: TareaId.nullable().optional() }),
  claim_task: z.strictObject({ item_id: ItemId, task_id: TareaId }),
  release_task: z.strictObject({ item_id: ItemId, task_id: TareaId }),
  update_task: z.strictObject({
    item_id: ItemId,
    task_id: TareaId,
    titulo: Texto.optional(),
    hecha: z.boolean().optional(),
    depende_de: TareaId.nullable().optional(),
  }),
  record_decision: z.strictObject({ item_id: ItemId, titulo: Texto, contexto: Texto, decision: Texto }),
  link_branch: z.strictObject({ rama: z.string().min(1), item_id: ItemId }),
} as const;

export type NombreTool = keyof typeof toolInputs;

/** Errores propios de cada tool (además de UNAUTHORIZED y CONFLICT, comunes a todas). */
export const toolErrores: Record<NombreTool, readonly CodigoError[]> = {
  list_items: [],
  get_item: ["NOT_FOUND"],
  check_overlap: ["VALIDATION"],
  create_item: ["VALIDATION"],
  update_item: ["NOT_FOUND", "VALIDATION"],
  create_task: ["NOT_FOUND", "VALIDATION"],
  claim_task: ["TASK_TAKEN", "TASK_BLOCKED", "NOT_FOUND"],
  release_task: ["NOT_ALLOWED", "NOT_FOUND"],
  update_task: ["NOT_FOUND", "VALIDATION"],
  record_decision: ["NOT_FOUND", "VALIDATION"],
  link_branch: ["NOT_FOUND", "ALREADY_LINKED"],
};

// ---------------------------------------------------------------------------
// Actor y commits
// ---------------------------------------------------------------------------

export const Via = z.enum(["ui", "mcp"]);
export const Actor = z.strictObject({ miembro: Handle, via: Via });

/** Autor de todos los commits en la rama hub. */
export const HUB_BOT = { name: "hub-bot", email: "hub-bot@glendervargas.me" } as const;

// ---------------------------------------------------------------------------
// Tipos
// ---------------------------------------------------------------------------

export type Clave = z.infer<typeof Clave>;
export type ItemId = z.infer<typeof ItemId>;
export type TareaId = z.infer<typeof TareaId>;
export type TipoItem = z.infer<typeof TipoItem>;
export type EstadoItem = z.infer<typeof EstadoItem>;
export type Tarea = z.infer<typeof Tarea>;
export type Item = z.infer<typeof Item>;
export type Decision = z.infer<typeof Decision>;
export type Config = z.infer<typeof Config>;
export type Cruce = z.infer<typeof Cruce>;
export type Alerta = z.infer<typeof Alerta>;
export type Onboarding = z.infer<typeof Onboarding>;
export type CodigoError = z.infer<typeof CodigoError>;
export type ErrorHub = z.infer<typeof ErrorHub>;
export type CambiosItem = z.infer<typeof CambiosItem>;
export type Via = z.infer<typeof Via>;
export type Actor = z.infer<typeof Actor>;
export type ToolInput<T extends NombreTool> = z.infer<(typeof toolInputs)[T]>;
