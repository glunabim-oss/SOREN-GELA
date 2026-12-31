CREATE TABLE "columna_opciones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"columna_id" uuid NOT NULL,
	"texto" text NOT NULL,
	"color" text NOT NULL,
	"posicion" integer NOT NULL,
	"archivada_en" timestamp with time zone,
	CONSTRAINT "columna_opciones_identidad" UNIQUE("columna_id","id"),
	CONSTRAINT "columna_opciones_color" CHECK ("columna_opciones"."color" in ('azul', 'verde', 'naranja', 'rojo', 'morado', 'turquesa', 'rosa', 'marino', 'pizarra', 'gris'))
);
--> statement-breakpoint
CREATE TABLE "columna_valores" (
	"columna_id" uuid NOT NULL,
	"organizacion_id" uuid NOT NULL,
	"registro" text NOT NULL,
	"tipo" text NOT NULL,
	"cliente_id" uuid,
	"oportunidad_id" uuid,
	"proyecto_id" uuid,
	"tarea_id" uuid,
	"entregable_id" uuid,
	"cuota_id" uuid,
	"gasto_id" uuid,
	"registro_id" uuid GENERATED ALWAYS AS (coalesce(cliente_id, oportunidad_id, proyecto_id, tarea_id, entregable_id, cuota_id, gasto_id)) STORED NOT NULL,
	"texto" text,
	"numero" numeric(18, 4),
	"fecha" date,
	"opcion_id" uuid,
	"usuario_id" uuid,
	"si" boolean,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "columna_valores_columna_id_registro_id_pk" PRIMARY KEY("columna_id","registro_id"),
	CONSTRAINT "columna_valores_un_registro" CHECK (num_nonnulls("columna_valores"."cliente_id", "columna_valores"."oportunidad_id", "columna_valores"."proyecto_id", "columna_valores"."tarea_id", "columna_valores"."entregable_id", "columna_valores"."cuota_id", "columna_valores"."gasto_id") = 1 and case "columna_valores"."registro" when 'cliente' then "columna_valores"."cliente_id" when 'oportunidad' then "columna_valores"."oportunidad_id" when 'proyecto' then "columna_valores"."proyecto_id" when 'tarea' then "columna_valores"."tarea_id" when 'entregable' then "columna_valores"."entregable_id" when 'cuota' then "columna_valores"."cuota_id" when 'gasto' then "columna_valores"."gasto_id" end is not null),
	CONSTRAINT "columna_valores_segun_tipo" CHECK (num_nonnulls("columna_valores"."texto", "columna_valores"."numero", "columna_valores"."fecha", "columna_valores"."opcion_id", "columna_valores"."usuario_id", "columna_valores"."si") = 1 and case "columna_valores"."tipo" when 'texto' then "columna_valores"."texto" is not null when 'enlace' then "columna_valores"."texto" is not null when 'numero' then "columna_valores"."numero" is not null when 'fecha' then "columna_valores"."fecha" is not null when 'estado' then "columna_valores"."opcion_id" is not null when 'persona' then "columna_valores"."usuario_id" is not null when 'si' then "columna_valores"."si" is true end)
);
--> statement-breakpoint
CREATE TABLE "columnas_propias" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organizacion_id" uuid NOT NULL,
	"registro" text NOT NULL,
	"tipo" text NOT NULL,
	"titulo" text NOT NULL,
	"posicion" integer NOT NULL,
	"sufijo" text,
	"suma" boolean DEFAULT false NOT NULL,
	"archivada_en" timestamp with time zone,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "columnas_propias_identidad" UNIQUE("id","organizacion_id","registro","tipo"),
	CONSTRAINT "columnas_propias_registro" CHECK ("columnas_propias"."registro" in ('cliente', 'oportunidad', 'proyecto', 'tarea', 'entregable', 'cuota', 'gasto')),
	CONSTRAINT "columnas_propias_tipo" CHECK ("columnas_propias"."tipo" in ('texto', 'numero', 'fecha', 'estado', 'persona', 'si', 'enlace')),
	CONSTRAINT "columnas_propias_numericas" CHECK ("columnas_propias"."tipo" = 'numero' or ("columnas_propias"."sufijo" is null and not "columnas_propias"."suma"))
);
--> statement-breakpoint
ALTER TABLE "columna_opciones" ADD CONSTRAINT "columna_opciones_columna_id_columnas_propias_id_fk" FOREIGN KEY ("columna_id") REFERENCES "public"."columnas_propias"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "columna_valores" ADD CONSTRAINT "columna_valores_cliente_id_clientes_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clientes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "columna_valores" ADD CONSTRAINT "columna_valores_oportunidad_id_oportunidades_id_fk" FOREIGN KEY ("oportunidad_id") REFERENCES "public"."oportunidades"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "columna_valores" ADD CONSTRAINT "columna_valores_proyecto_id_proyectos_id_fk" FOREIGN KEY ("proyecto_id") REFERENCES "public"."proyectos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "columna_valores" ADD CONSTRAINT "columna_valores_tarea_id_tareas_id_fk" FOREIGN KEY ("tarea_id") REFERENCES "public"."tareas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "columna_valores" ADD CONSTRAINT "columna_valores_entregable_id_entregables_id_fk" FOREIGN KEY ("entregable_id") REFERENCES "public"."entregables"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "columna_valores" ADD CONSTRAINT "columna_valores_cuota_id_cuotas_id_fk" FOREIGN KEY ("cuota_id") REFERENCES "public"."cuotas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "columna_valores" ADD CONSTRAINT "columna_valores_gasto_id_gastos_id_fk" FOREIGN KEY ("gasto_id") REFERENCES "public"."gastos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "columna_valores" ADD CONSTRAINT "columna_valores_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "columna_valores" ADD CONSTRAINT "columna_valores_columna" FOREIGN KEY ("columna_id","organizacion_id","registro","tipo") REFERENCES "public"."columnas_propias"("id","organizacion_id","registro","tipo") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "columna_valores" ADD CONSTRAINT "columna_valores_opcion" FOREIGN KEY ("columna_id","opcion_id") REFERENCES "public"."columna_opciones"("columna_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "columnas_propias" ADD CONSTRAINT "columnas_propias_organizacion_id_organizaciones_id_fk" FOREIGN KEY ("organizacion_id") REFERENCES "public"."organizaciones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "columna_valores_registro_id_index" ON "columna_valores" USING btree ("registro_id");--> statement-breakpoint
CREATE UNIQUE INDEX "columnas_propias_titulo_unico" ON "columnas_propias" USING btree ("organizacion_id","registro",lower("titulo")) WHERE "columnas_propias"."archivada_en" is null;