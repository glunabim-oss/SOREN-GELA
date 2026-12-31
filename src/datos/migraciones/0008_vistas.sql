CREATE TABLE "vistas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organizacion_id" uuid NOT NULL,
	"tablero" text NOT NULL,
	"nombre" text NOT NULL,
	"autor_id" uuid NOT NULL,
	"equipo" boolean DEFAULT false NOT NULL,
	"contenido" jsonb NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vistas_tablero" CHECK ("vistas"."tablero" in ('clientes', 'oportunidades', 'licitaciones', 'proyectos', 'plan', 'entregables', 'generales', 'mias', 'cuotas', 'cobros', 'liquidaciones', 'gastos-todos', 'gastos-proyecto', 'gastos-fijo', 'gastos-rendicion', 'caja', 'documentos'))
);
--> statement-breakpoint
ALTER TABLE "vistas" ADD CONSTRAINT "vistas_organizacion_id_organizaciones_id_fk" FOREIGN KEY ("organizacion_id") REFERENCES "public"."organizaciones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vistas" ADD CONSTRAINT "vistas_autor_id_usuarios_id_fk" FOREIGN KEY ("autor_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "vistas_equipo_nombre" ON "vistas" USING btree ("organizacion_id","tablero",lower("nombre")) WHERE "vistas"."equipo";--> statement-breakpoint
CREATE UNIQUE INDEX "vistas_personal_nombre" ON "vistas" USING btree ("organizacion_id","tablero","autor_id",lower("nombre")) WHERE not "vistas"."equipo";