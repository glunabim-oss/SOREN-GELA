CREATE TABLE "comentarios" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organizacion_id" uuid NOT NULL,
	"cliente_id" uuid,
	"oportunidad_id" uuid,
	"proyecto_id" uuid,
	"tarea_id" uuid,
	"entregable_id" uuid,
	"cuota_id" uuid,
	"gasto_id" uuid,
	"texto" text NOT NULL,
	"autor_id" uuid NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "comentarios_un_registro" CHECK (num_nonnulls("comentarios"."cliente_id", "comentarios"."oportunidad_id", "comentarios"."proyecto_id", "comentarios"."tarea_id", "comentarios"."entregable_id", "comentarios"."cuota_id", "comentarios"."gasto_id") = 1)
);
--> statement-breakpoint
ALTER TABLE "comentarios" ADD CONSTRAINT "comentarios_organizacion_id_organizaciones_id_fk" FOREIGN KEY ("organizacion_id") REFERENCES "public"."organizaciones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comentarios" ADD CONSTRAINT "comentarios_cliente_id_clientes_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clientes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comentarios" ADD CONSTRAINT "comentarios_oportunidad_id_oportunidades_id_fk" FOREIGN KEY ("oportunidad_id") REFERENCES "public"."oportunidades"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comentarios" ADD CONSTRAINT "comentarios_proyecto_id_proyectos_id_fk" FOREIGN KEY ("proyecto_id") REFERENCES "public"."proyectos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comentarios" ADD CONSTRAINT "comentarios_tarea_id_tareas_id_fk" FOREIGN KEY ("tarea_id") REFERENCES "public"."tareas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comentarios" ADD CONSTRAINT "comentarios_entregable_id_entregables_id_fk" FOREIGN KEY ("entregable_id") REFERENCES "public"."entregables"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comentarios" ADD CONSTRAINT "comentarios_cuota_id_cuotas_id_fk" FOREIGN KEY ("cuota_id") REFERENCES "public"."cuotas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comentarios" ADD CONSTRAINT "comentarios_gasto_id_gastos_id_fk" FOREIGN KEY ("gasto_id") REFERENCES "public"."gastos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comentarios" ADD CONSTRAINT "comentarios_autor_id_usuarios_id_fk" FOREIGN KEY ("autor_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "comentarios_cliente_id_index" ON "comentarios" USING btree ("cliente_id");--> statement-breakpoint
CREATE INDEX "comentarios_oportunidad_id_index" ON "comentarios" USING btree ("oportunidad_id");--> statement-breakpoint
CREATE INDEX "comentarios_proyecto_id_index" ON "comentarios" USING btree ("proyecto_id");--> statement-breakpoint
CREATE INDEX "comentarios_tarea_id_index" ON "comentarios" USING btree ("tarea_id");--> statement-breakpoint
CREATE INDEX "comentarios_entregable_id_index" ON "comentarios" USING btree ("entregable_id");--> statement-breakpoint
CREATE INDEX "comentarios_cuota_id_index" ON "comentarios" USING btree ("cuota_id");--> statement-breakpoint
CREATE INDEX "comentarios_gasto_id_index" ON "comentarios" USING btree ("gasto_id");