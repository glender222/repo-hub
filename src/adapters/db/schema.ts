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
export const viaEnum = pgEnum("via", ["ui", "mcp"]);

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
