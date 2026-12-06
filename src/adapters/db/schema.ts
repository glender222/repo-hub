/**
 * PostgreSQL: índice reconstruible de la rama hub + identidad.
 * La fuente de verdad del plan es la rama hub; todo lo que está en items_indice
 * y decisiones_indice se puede reconstruir sincronizando.
 */
import { sql } from "drizzle-orm";
import {
  bigint,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const planEnum = pgEnum("plan", ["gratis", "team"]);
export const rolEnum = pgEnum("rol", ["owner", "miembro"]);
export const viaEnum = pgEnum("via", ["ui", "mcp", "sistema"]);

export const miembros = pgTable("miembros", {
  id: serial("id").primaryKey(),
  githubId: bigint("github_id", { mode: "number" }).notNull().unique(),
  handle: text("handle").notNull().unique(),
  nombre: text("nombre"),
  avatarUrl: text("avatar_url"),
  creado: timestamp("creado", { withTimezone: true }).notNull().defaultNow(),
  ultimoIngreso: timestamp("ultimo_ingreso", { withTimezone: true }).notNull().defaultNow(),
});

export const proyectos = pgTable(
  "proyectos",
  {
    id: serial("id").primaryKey(),
    repoOwner: text("repo_owner").notNull(),
    repoNombre: text("repo_nombre").notNull(),
    clave: text("clave").notNull(),
    plan: planEnum("plan").notNull().default("gratis"),
    ownerId: integer("owner_id")
      .notNull()
      .references(() => miembros.id),
    /** Token OAuth del owner (scope repo), cifrado con AES-256-GCM. Solo del owner. */
    tokenOwnerCifrado: text("token_owner_cifrado").notNull(),
    ultimaSync: timestamp("ultima_sync", { withTimezone: true }),
    /** docs/hub/config.yml tal como quedó en la última lectura (índice). */
    config: jsonb("config"),
    /** Archivos de la rama hub que no cumplen el esquema (se avisan en la UI). */
    archivosInvalidos: jsonb("archivos_invalidos").$type<string[]>().notNull().default([]),
    /** Último commit de la rama hub ya revisado en busca de ediciones externas (HU-20). */
    hubSha: text("hub_sha"),
    creado: timestamp("creado", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("proyectos_repo_idx").on(t.repoOwner, t.repoNombre)],
);

export const membresias = pgTable(
  "membresias",
  {
    proyectoId: integer("proyecto_id")
      .notNull()
      .references(() => proyectos.id, { onDelete: "cascade" }),
    miembroId: integer("miembro_id")
      .notNull()
      .references(() => miembros.id, { onDelete: "cascade" }),
    rol: rolEnum("rol").notNull().default("miembro"),
    ultimoAcceso: timestamp("ultimo_acceso", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.proyectoId, t.miembroId] })],
);

export const itemsIndice = pgTable(
  "items_indice",
  {
    proyectoId: integer("proyecto_id")
      .notNull()
      .references(() => proyectos.id, { onDelete: "cascade" }),
    itemId: text("item_id").notNull(),
    /** sha del blob en la rama hub (para escrituras con control de versión) */
    sha: text("sha").notNull(),
    datos: jsonb("datos").notNull(),
    actualizado: timestamp("actualizado", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.proyectoId, t.itemId] })],
);

export const decisionesIndice = pgTable(
  "decisiones_indice",
  {
    proyectoId: integer("proyecto_id")
      .notNull()
      .references(() => proyectos.id, { onDelete: "cascade" }),
    decisionId: text("decision_id").notNull(),
    itemId: text("item_id").notNull(),
    sha: text("sha").notNull(),
    datos: jsonb("datos").notNull(),
    actualizado: timestamp("actualizado", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.proyectoId, t.decisionId] })],
);

export const actividad = pgTable(
  "actividad",
  {
    id: serial("id").primaryKey(),
    proyectoId: integer("proyecto_id")
      .notNull()
      .references(() => proyectos.id, { onDelete: "cascade" }),
    itemId: text("item_id"),
    tareaId: text("tarea_id"),
    decisionId: text("decision_id"),
    /** Nombre de la acción, igual al de la tool/servicio: claim_task, record_decision, sync... */
    accion: text("accion").notNull(),
    /** Texto para humanos: "tomó T1", "registró DEC-3" */
    descripcion: text("descripcion").notNull(),
    actor: text("actor").notNull(),
    via: viaEnum("via").notNull(),
    sha: text("sha"),
    creada: timestamp("creada", { withTimezone: true })
      .notNull()
      .default(sql`now()`),
  },
  (t) => [index("actividad_item_idx").on(t.proyectoId, t.itemId, t.creada)],
);

/** Ramas y PRs del repo (índice de la sincronización, HU-08). Una fila por rama; el PR va adentro. */
export const ramas = pgTable(
  "ramas",
  {
    proyectoId: integer("proyecto_id")
      .notNull()
      .references(() => proyectos.id, { onDelete: "cascade" }),
    nombre: text("nombre").notNull(),
    autor: text("autor").notNull(),
    archivos: jsonb("archivos").$type<string[]>().notNull(),
    ultimoCommit: timestamp("ultimo_commit", { withTimezone: true }).notNull(),
    sha: text("sha"),
    pr: jsonb("pr").$type<{ numero: number; titulo: string; estado: "abierto" | "mergeado" | "cerrado" } | null>(),
  },
  (t) => [primaryKey({ columns: [t.proyectoId, t.nombre] })],
);

/** Alertas descartadas: se recuerdan por (tipo, rama o sha, item_afectado) = clave. */
export const alertasDescartadas = pgTable(
  "alertas_descartadas",
  {
    proyectoId: integer("proyecto_id")
      .notNull()
      .references(() => proyectos.id, { onDelete: "cascade" }),
    clave: text("clave").notNull(),
    miembroId: integer("miembro_id").references(() => miembros.id, { onDelete: "set null" }),
    creada: timestamp("creada", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.proyectoId, t.clave] })],
);

/** Tokens de agentes (HU-13): se guarda solo el hash; el token se muestra una vez. */
export const tokensAgente = pgTable(
  "tokens_agente",
  {
    id: serial("id").primaryKey(),
    proyectoId: integer("proyecto_id")
      .notNull()
      .references(() => proyectos.id, { onDelete: "cascade" }),
    miembroId: integer("miembro_id")
      .notNull()
      .references(() => miembros.id, { onDelete: "cascade" }),
    /** Producto del agente: "Claude Code", "Cursor"... */
    producto: text("producto").notNull(),
    /** sha256 del token, en hex. */
    hash: text("hash").notNull().unique(),
    /** Primeros caracteres, para reconocerlo en la lista ("rh_a1b2…"). */
    prefijo: text("prefijo").notNull(),
    creado: timestamp("creado", { withTimezone: true }).notNull().defaultNow(),
    ultimoUso: timestamp("ultimo_uso", { withTimezone: true }),
    revocado: timestamp("revocado", { withTimezone: true }),
  },
  (t) => [index("tokens_agente_miembro_idx").on(t.proyectoId, t.miembroId)],
);

/** Links de invitación (HU-17): se guarda solo el hash; un link nuevo reemplaza al anterior. */
export const invitaciones = pgTable(
  "invitaciones",
  {
    id: serial("id").primaryKey(),
    proyectoId: integer("proyecto_id")
      .notNull()
      .references(() => proyectos.id, { onDelete: "cascade" }),
    creadaPor: integer("creada_por")
      .notNull()
      .references(() => miembros.id, { onDelete: "cascade" }),
    /** sha256 del token del link, en hex. */
    hash: text("hash").notNull().unique(),
    creada: timestamp("creada", { withTimezone: true }).notNull().defaultNow(),
    vence: timestamp("vence", { withTimezone: true }).notNull(),
    revocada: timestamp("revocada", { withTimezone: true }),
  },
  (t) => [index("invitaciones_proyecto_idx").on(t.proyectoId)],
);

/** Resúmenes generados con IA (HU-16). El último es el que se muestra; el conteo mensual aplica el límite del plan. */
export const onboardings = pgTable(
  "onboardings",
  {
    id: serial("id").primaryKey(),
    proyectoId: integer("proyecto_id")
      .notNull()
      .references(() => proyectos.id, { onDelete: "cascade" }),
    miembroId: integer("miembro_id").references(() => miembros.id, { onDelete: "set null" }),
    datos: jsonb("datos").notNull(),
    modelo: text("modelo").notNull(),
    fuentesItems: integer("fuentes_items").notNull(),
    fuentesDecisiones: integer("fuentes_decisiones").notNull(),
    creado: timestamp("creado", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("onboardings_proyecto_idx").on(t.proyectoId, t.creado)],
);

export const estadoExternaEnum = pgEnum("estado_externa", ["abierta", "aceptada", "revertida"]);

/** Commits en la rama hub que no hizo hub-bot (HU-20). */
export const edicionesExternas = pgTable(
  "ediciones_externas",
  {
    proyectoId: integer("proyecto_id")
      .notNull()
      .references(() => proyectos.id, { onDelete: "cascade" }),
    sha: text("sha").notNull(),
    autor: text("autor").notNull(),
    mensaje: text("mensaje").notNull(),
    archivos: jsonb("archivos").$type<string[]>().notNull(),
    fecha: timestamp("fecha", { withTimezone: true }).notNull(),
    estado: estadoExternaEnum("estado").notNull().default("abierta"),
    resueltaPor: integer("resuelta_por").references(() => miembros.id, { onDelete: "set null" }),
    resuelta: timestamp("resuelta", { withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.proyectoId, t.sha] })],
);
