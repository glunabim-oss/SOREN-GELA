CREATE TABLE "despliegue_eventos" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "despliegue_eventos_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"despliegue" uuid NOT NULL,
	"estado" text NOT NULL,
	"version" text NOT NULL,
	"revision" text NOT NULL,
	"digest" text,
	"version_anterior" text,
	"origen" text NOT NULL,
	"esquema" integer,
	"respaldo" text,
	"detalle" text,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "despliegue_eventos_estado" CHECK ("despliegue_eventos"."estado" in ('disponible', 'programada', 'preparando', 'migrando', 'verificando', 'instalada', 'fallida', 'revertida')),
	CONSTRAINT "despliegue_eventos_origen" CHECK ("despliegue_eventos"."origen" in ('manual', 'automatica'))
);
--> statement-breakpoint
CREATE INDEX "despliegue_eventos_despliegue_index" ON "despliegue_eventos" USING btree ("despliegue");--> statement-breakpoint
CREATE TRIGGER despliegue_eventos_inmutable BEFORE UPDATE OR DELETE ON despliegue_eventos FOR EACH ROW EXECUTE FUNCTION impedir_cambios();
