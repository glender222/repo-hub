CREATE TYPE "public"."plan" AS ENUM('gratis', 'team');--> statement-breakpoint
CREATE TYPE "public"."rol" AS ENUM('owner', 'miembro');--> statement-breakpoint
CREATE TYPE "public"."via" AS ENUM('ui', 'mcp');--> statement-breakpoint
CREATE TABLE "actividad" (
	"id" serial PRIMARY KEY NOT NULL,
	"proyecto_id" integer NOT NULL,
	"item_id" text,
	"tarea_id" text,
	"decision_id" text,
	"accion" text NOT NULL,
	"descripcion" text NOT NULL,
	"actor" text NOT NULL,
	"via" "via" NOT NULL,
	"sha" text,
	"creada" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "decisiones_indice" (
	"proyecto_id" integer NOT NULL,
	"decision_id" text NOT NULL,
	"item_id" text NOT NULL,
	"sha" text NOT NULL,
	"datos" jsonb NOT NULL,
	"actualizado" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "decisiones_indice_proyecto_id_decision_id_pk" PRIMARY KEY("proyecto_id","decision_id")
);
--> statement-breakpoint
CREATE TABLE "items_indice" (
	"proyecto_id" integer NOT NULL,
	"item_id" text NOT NULL,
	"sha" text NOT NULL,
	"datos" jsonb NOT NULL,
	"actualizado" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "items_indice_proyecto_id_item_id_pk" PRIMARY KEY("proyecto_id","item_id")
);
--> statement-breakpoint
CREATE TABLE "membresias" (
	"proyecto_id" integer NOT NULL,
	"miembro_id" integer NOT NULL,
	"rol" "rol" DEFAULT 'miembro' NOT NULL,
	"ultimo_acceso" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "membresias_proyecto_id_miembro_id_pk" PRIMARY KEY("proyecto_id","miembro_id")
);
--> statement-breakpoint
CREATE TABLE "miembros" (
	"id" serial PRIMARY KEY NOT NULL,
	"github_id" bigint NOT NULL,
	"handle" text NOT NULL,
	"nombre" text,
	"avatar_url" text,
	"creado" timestamp with time zone DEFAULT now() NOT NULL,
	"ultimo_ingreso" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "miembros_github_id_unique" UNIQUE("github_id"),
	CONSTRAINT "miembros_handle_unique" UNIQUE("handle")
);
--> statement-breakpoint
CREATE TABLE "proyectos" (
	"id" serial PRIMARY KEY NOT NULL,
	"repo_owner" text NOT NULL,
	"repo_nombre" text NOT NULL,
	"clave" text NOT NULL,
	"plan" "plan" DEFAULT 'gratis' NOT NULL,
	"owner_id" integer NOT NULL,
	"token_owner_cifrado" text NOT NULL,
	"ultima_sync" timestamp with time zone,
	"creado" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "actividad" ADD CONSTRAINT "actividad_proyecto_id_proyectos_id_fk" FOREIGN KEY ("proyecto_id") REFERENCES "public"."proyectos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "decisiones_indice" ADD CONSTRAINT "decisiones_indice_proyecto_id_proyectos_id_fk" FOREIGN KEY ("proyecto_id") REFERENCES "public"."proyectos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "items_indice" ADD CONSTRAINT "items_indice_proyecto_id_proyectos_id_fk" FOREIGN KEY ("proyecto_id") REFERENCES "public"."proyectos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "membresias" ADD CONSTRAINT "membresias_proyecto_id_proyectos_id_fk" FOREIGN KEY ("proyecto_id") REFERENCES "public"."proyectos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "membresias" ADD CONSTRAINT "membresias_miembro_id_miembros_id_fk" FOREIGN KEY ("miembro_id") REFERENCES "public"."miembros"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proyectos" ADD CONSTRAINT "proyectos_owner_id_miembros_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."miembros"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "actividad_item_idx" ON "actividad" USING btree ("proyecto_id","item_id","creada");--> statement-breakpoint
CREATE UNIQUE INDEX "proyectos_repo_idx" ON "proyectos" USING btree ("repo_owner","repo_nombre");