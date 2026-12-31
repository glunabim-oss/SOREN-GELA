CREATE TABLE "codigos_respaldo" (
	"usuario_id" uuid NOT NULL,
	"huella" text NOT NULL,
	"usado_en" timestamp with time zone,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "codigos_respaldo_usuario_id_huella_pk" PRIMARY KEY("usuario_id","huella")
);
--> statement-breakpoint
CREATE TABLE "ingresos_pendientes" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"usuario_id" uuid NOT NULL,
	"organizacion_id" uuid NOT NULL,
	"expira_en" timestamp with time zone NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "segundos_factores" (
	"usuario_id" uuid PRIMARY KEY NOT NULL,
	"secreto" text,
	"activado_en" timestamp with time zone,
	"ultimo_paso" bigint,
	"nuevo" text,
	"nuevo_en" timestamp with time zone,
	CONSTRAINT "segundos_factores_activo" CHECK (("segundos_factores"."secreto" is null) = ("segundos_factores"."activado_en" is null) and ("segundos_factores"."secreto" is null) = ("segundos_factores"."ultimo_paso" is null)),
	CONSTRAINT "segundos_factores_nuevo" CHECK (("segundos_factores"."nuevo" is null) = ("segundos_factores"."nuevo_en" is null))
);
--> statement-breakpoint
ALTER TABLE "organizaciones" ADD COLUMN "exige_segundo_factor" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "sesiones" ADD COLUMN "con_segundo_factor" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "codigos_respaldo" ADD CONSTRAINT "codigos_respaldo_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ingresos_pendientes" ADD CONSTRAINT "ingresos_pendientes_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ingresos_pendientes" ADD CONSTRAINT "ingresos_pendientes_organizacion_id_organizaciones_id_fk" FOREIGN KEY ("organizacion_id") REFERENCES "public"."organizaciones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "segundos_factores" ADD CONSTRAINT "segundos_factores_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ingresos_pendientes_usuario_id_index" ON "ingresos_pendientes" USING btree ("usuario_id");--> statement-breakpoint
-- La demostración sigue abriendo con una clave común. Una organización real lo exige desde el primer ingreso.
UPDATE "organizaciones" SET "exige_segundo_factor" = false WHERE "es_demostracion";
