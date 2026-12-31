CREATE TABLE "alertas_tecnicas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clave" text NOT NULL,
	"severidad" text NOT NULL,
	"mensaje" text NOT NULL,
	"observada_en" timestamp with time zone DEFAULT now() NOT NULL,
	"abierta_en" timestamp with time zone,
	"avisada_en" timestamp with time zone,
	"resuelta_en" timestamp with time zone,
	CONSTRAINT "alertas_tecnicas_severidad" CHECK ("alertas_tecnicas"."severidad" in ('critica', 'alta', 'media'))
);
--> statement-breakpoint
CREATE TABLE "incidentes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"huella" text NOT NULL,
	"codigo" text NOT NULL,
	"operacion" text,
	"superficie" text NOT NULL,
	"dependencia" text,
	"mensaje" text NOT NULL,
	"correlacion" text NOT NULL,
	"organizacion_id" uuid,
	"actor_tipo" text,
	"version" text NOT NULL,
	"revision" text NOT NULL,
	"ambiente" text NOT NULL,
	"ocurrencias" integer DEFAULT 1 NOT NULL,
	"ultimo_en" timestamp with time zone DEFAULT now() NOT NULL,
	"resuelto_en" timestamp with time zone,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "procesos" (
	"id" text PRIMARY KEY NOT NULL,
	"tipo" text NOT NULL,
	"version" text NOT NULL,
	"revision" text NOT NULL,
	"ambiente" text NOT NULL,
	"iniciado_en" timestamp with time zone NOT NULL,
	"latido_en" timestamp with time zone DEFAULT now() NOT NULL,
	"detenido_en" timestamp with time zone,
	"detalle" jsonb DEFAULT '{}'::jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "respaldos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tipo" text NOT NULL,
	"correcto" boolean NOT NULL,
	"archivo" text,
	"bytes" bigint,
	"sha256" text,
	"externo" boolean DEFAULT false NOT NULL,
	"detalle" text,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "respaldos_tipo" CHECK ("respaldos"."tipo" in ('respaldo', 'restauracion'))
);
--> statement-breakpoint
CREATE TABLE "trabajo_intentos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"trabajo_id" uuid NOT NULL,
	"numero" integer NOT NULL,
	"proceso" text NOT NULL,
	"version" text NOT NULL,
	"inicio" timestamp with time zone DEFAULT now() NOT NULL,
	"fin" timestamp with time zone,
	"resultado" text DEFAULT 'en_curso' NOT NULL,
	"codigo_error" text,
	"error" text,
	CONSTRAINT "trabajo_intentos_resultado" CHECK ("trabajo_intentos"."resultado" in ('en_curso', 'correcto', 'error', 'interrumpido'))
);
--> statement-breakpoint
ALTER TABLE "auditoria" ADD COLUMN "visibilidad" text DEFAULT 'configuracion.administrar' NOT NULL;--> statement-breakpoint
ALTER TABLE "auditoria" ADD COLUMN "visibilidad_cambios" text;--> statement-breakpoint
ALTER TABLE "auditoria" ADD COLUMN "correlacion" text;--> statement-breakpoint
ALTER TABLE "auditoria" ADD COLUMN "operacion" text;--> statement-breakpoint
ALTER TABLE "trabajos" ADD COLUMN "correlacion" text;--> statement-breakpoint
ALTER TABLE "trabajos" ADD COLUMN "reintentos_manuales" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "trabajo_intentos" ADD CONSTRAINT "trabajo_intentos_trabajo_id_trabajos_id_fk" FOREIGN KEY ("trabajo_id") REFERENCES "public"."trabajos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "alertas_tecnicas_vigente" ON "alertas_tecnicas" USING btree ("clave") WHERE "alertas_tecnicas"."resuelta_en" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "incidentes_huella_abierta" ON "incidentes" USING btree ("huella") WHERE "incidentes"."resuelto_en" is null;--> statement-breakpoint
CREATE INDEX "incidentes_correlacion_index" ON "incidentes" USING btree ("correlacion");--> statement-breakpoint
CREATE INDEX "procesos_tipo_latido_en_index" ON "procesos" USING btree ("tipo","latido_en");--> statement-breakpoint
CREATE INDEX "respaldos_tipo_creado_en_index" ON "respaldos" USING btree ("tipo","creado_en");--> statement-breakpoint
CREATE INDEX "trabajo_intentos_trabajo_id_inicio_index" ON "trabajo_intentos" USING btree ("trabajo_id","inicio");--> statement-breakpoint
CREATE INDEX "auditoria_correlacion_index" ON "auditoria" USING btree ("correlacion");--> statement-breakpoint
CREATE INDEX "trabajos_correlacion_index" ON "trabajos" USING btree ("correlacion");