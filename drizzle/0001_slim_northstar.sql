ALTER TYPE "public"."via" ADD VALUE 'sistema';--> statement-breakpoint
CREATE TABLE "alertas_descartadas" (
	"proyecto_id" integer NOT NULL,
	"clave" text NOT NULL,
	"miembro_id" integer,
	"creada" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "alertas_descartadas_proyecto_id_clave_pk" PRIMARY KEY("proyecto_id","clave")
);
--> statement-breakpoint
CREATE TABLE "ramas" (
	"proyecto_id" integer NOT NULL,
	"nombre" text NOT NULL,
	"autor" text NOT NULL,
	"archivos" jsonb NOT NULL,
	"ultimo_commit" timestamp with time zone NOT NULL,
	"sha" text,
	"pr" jsonb,
	CONSTRAINT "ramas_proyecto_id_nombre_pk" PRIMARY KEY("proyecto_id","nombre")
);
--> statement-breakpoint
CREATE TABLE "tokens_agente" (
	"id" serial PRIMARY KEY NOT NULL,
	"proyecto_id" integer NOT NULL,
	"miembro_id" integer NOT NULL,
	"producto" text NOT NULL,
	"hash" text NOT NULL,
	"prefijo" text NOT NULL,
	"creado" timestamp with time zone DEFAULT now() NOT NULL,
	"ultimo_uso" timestamp with time zone,
	"revocado" timestamp with time zone,
	CONSTRAINT "tokens_agente_hash_unique" UNIQUE("hash")
);
--> statement-breakpoint
ALTER TABLE "proyectos" ADD COLUMN "config" jsonb;--> statement-breakpoint
ALTER TABLE "proyectos" ADD COLUMN "archivos_invalidos" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "alertas_descartadas" ADD CONSTRAINT "alertas_descartadas_proyecto_id_proyectos_id_fk" FOREIGN KEY ("proyecto_id") REFERENCES "public"."proyectos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alertas_descartadas" ADD CONSTRAINT "alertas_descartadas_miembro_id_miembros_id_fk" FOREIGN KEY ("miembro_id") REFERENCES "public"."miembros"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ramas" ADD CONSTRAINT "ramas_proyecto_id_proyectos_id_fk" FOREIGN KEY ("proyecto_id") REFERENCES "public"."proyectos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tokens_agente" ADD CONSTRAINT "tokens_agente_proyecto_id_proyectos_id_fk" FOREIGN KEY ("proyecto_id") REFERENCES "public"."proyectos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tokens_agente" ADD CONSTRAINT "tokens_agente_miembro_id_miembros_id_fk" FOREIGN KEY ("miembro_id") REFERENCES "public"."miembros"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "tokens_agente_miembro_idx" ON "tokens_agente" USING btree ("proyecto_id","miembro_id");