CREATE TYPE "public"."estado_externa" AS ENUM('abierta', 'aceptada', 'revertida');--> statement-breakpoint
CREATE TABLE "ediciones_externas" (
	"proyecto_id" integer NOT NULL,
	"sha" text NOT NULL,
	"autor" text NOT NULL,
	"mensaje" text NOT NULL,
	"archivos" jsonb NOT NULL,
	"fecha" timestamp with time zone NOT NULL,
	"estado" "estado_externa" DEFAULT 'abierta' NOT NULL,
	"resuelta_por" integer,
	"resuelta" timestamp with time zone,
	CONSTRAINT "ediciones_externas_proyecto_id_sha_pk" PRIMARY KEY("proyecto_id","sha")
);
--> statement-breakpoint
CREATE TABLE "invitaciones" (
	"id" serial PRIMARY KEY NOT NULL,
	"proyecto_id" integer NOT NULL,
	"creada_por" integer NOT NULL,
	"hash" text NOT NULL,
	"creada" timestamp with time zone DEFAULT now() NOT NULL,
	"vence" timestamp with time zone NOT NULL,
	"revocada" timestamp with time zone,
	CONSTRAINT "invitaciones_hash_unique" UNIQUE("hash")
);
--> statement-breakpoint
CREATE TABLE "onboardings" (
	"id" serial PRIMARY KEY NOT NULL,
	"proyecto_id" integer NOT NULL,
	"miembro_id" integer,
	"datos" jsonb NOT NULL,
	"modelo" text NOT NULL,
	"fuentes_items" integer NOT NULL,
	"fuentes_decisiones" integer NOT NULL,
	"creado" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "proyectos" ADD COLUMN "hub_sha" text;--> statement-breakpoint
ALTER TABLE "ediciones_externas" ADD CONSTRAINT "ediciones_externas_proyecto_id_proyectos_id_fk" FOREIGN KEY ("proyecto_id") REFERENCES "public"."proyectos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ediciones_externas" ADD CONSTRAINT "ediciones_externas_resuelta_por_miembros_id_fk" FOREIGN KEY ("resuelta_por") REFERENCES "public"."miembros"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitaciones" ADD CONSTRAINT "invitaciones_proyecto_id_proyectos_id_fk" FOREIGN KEY ("proyecto_id") REFERENCES "public"."proyectos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitaciones" ADD CONSTRAINT "invitaciones_creada_por_miembros_id_fk" FOREIGN KEY ("creada_por") REFERENCES "public"."miembros"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "onboardings" ADD CONSTRAINT "onboardings_proyecto_id_proyectos_id_fk" FOREIGN KEY ("proyecto_id") REFERENCES "public"."proyectos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "onboardings" ADD CONSTRAINT "onboardings_miembro_id_miembros_id_fk" FOREIGN KEY ("miembro_id") REFERENCES "public"."miembros"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "invitaciones_proyecto_idx" ON "invitaciones" USING btree ("proyecto_id");--> statement-breakpoint
CREATE INDEX "onboardings_proyecto_idx" ON "onboardings" USING btree ("proyecto_id","creado");