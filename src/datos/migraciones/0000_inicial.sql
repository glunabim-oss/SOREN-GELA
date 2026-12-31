CREATE TABLE "acuerdo_partes" (
	"acuerdo_id" uuid NOT NULL,
	"participante_id" uuid NOT NULL,
	"porcentaje" numeric(7, 4) NOT NULL,
	CONSTRAINT "acuerdo_partes_acuerdo_id_participante_id_pk" PRIMARY KEY("acuerdo_id","participante_id"),
	CONSTRAINT "acuerdo_partes_rango" CHECK ("acuerdo_partes"."porcentaje" > 0 and "acuerdo_partes"."porcentaje" <= 100)
);
--> statement-breakpoint
CREATE TABLE "acuerdos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"proyecto_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"vigente_desde" date NOT NULL,
	"notas" text,
	"creado_por" uuid,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "acuerdos_version" UNIQUE("proyecto_id","version"),
	CONSTRAINT "acuerdos_vigencia" UNIQUE("proyecto_id","vigente_desde")
);
--> statement-breakpoint
CREATE TABLE "alertas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organizacion_id" uuid NOT NULL,
	"clave" text NOT NULL,
	"permiso" text NOT NULL,
	"gravedad" text NOT NULL,
	"mensaje" text NOT NULL,
	"enlace" text NOT NULL,
	"proyecto_id" uuid,
	"resuelta_en" timestamp with time zone,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "auditoria" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "auditoria_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"organizacion_id" uuid NOT NULL,
	"actor_tipo" text NOT NULL,
	"actor_id" text,
	"actor_nombre" text NOT NULL,
	"accion" text NOT NULL,
	"entidad" text NOT NULL,
	"entidad_id" text,
	"proyecto_id" uuid,
	"resumen" text NOT NULL,
	"cambios" jsonb,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "auditoria_actor" CHECK ("auditoria"."actor_tipo" in ('usuario', 'servicio', 'sistema', 'cliente'))
);
--> statement-breakpoint
CREATE TABLE "clientes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organizacion_id" uuid NOT NULL,
	"nombre" text NOT NULL,
	"razon_social" text,
	"rut" text,
	"giro" text,
	"direccion" text,
	"estado" text DEFAULT 'activo' NOT NULL,
	"notas" text,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "clientes_estado" CHECK ("clientes"."estado" in ('activo', 'inactivo', 'bloqueado'))
);
--> statement-breakpoint
CREATE TABLE "cobro_aplicaciones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"cobro_id" uuid NOT NULL,
	"cuota_id" uuid NOT NULL,
	"monto_cobro" numeric(18, 4) NOT NULL,
	"monto_cuota" numeric(18, 4) NOT NULL,
	"uf_valor" numeric(18, 4),
	"uf_fecha" date,
	"uf_fuente" text,
	CONSTRAINT "cobro_aplicaciones_unica" UNIQUE("cobro_id","cuota_id"),
	CONSTRAINT "cobro_aplicaciones_positiva" CHECK ("cobro_aplicaciones"."monto_cobro" > 0 and "cobro_aplicaciones"."monto_cuota" > 0),
	CONSTRAINT "cobro_aplicaciones_uf" CHECK ("cobro_aplicaciones"."uf_valor" is null or ("cobro_aplicaciones"."uf_fecha" is not null and "cobro_aplicaciones"."uf_fuente" is not null))
);
--> statement-breakpoint
CREATE TABLE "cobros" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organizacion_id" uuid NOT NULL,
	"cliente_id" uuid NOT NULL,
	"fecha" date NOT NULL,
	"moneda" text NOT NULL,
	"monto" numeric(18, 4) NOT NULL,
	"origen" text NOT NULL,
	"referencia" text NOT NULL,
	"documento_id" uuid,
	"registrado_por" uuid,
	"anulado_en" timestamp with time zone,
	"anulado_motivo" text,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cobros_moneda" CHECK ("cobros"."moneda" in ('CLP', 'UF', 'USD')),
	CONSTRAINT "cobros_positivo" CHECK ("cobros"."monto" > 0),
	CONSTRAINT "cobros_clp_entero" CHECK ("cobros"."moneda" <> 'CLP' or "cobros"."monto" = trunc("cobros"."monto"))
);
--> statement-breakpoint
CREATE TABLE "contactos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"cliente_id" uuid NOT NULL,
	"nombre" text NOT NULL,
	"cargo" text,
	"correo" text,
	"telefono" text,
	"archivado_en" timestamp with time zone,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "correlativos" (
	"organizacion_id" uuid NOT NULL,
	"serie" text NOT NULL,
	"ultimo" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "correlativos_organizacion_id_serie_pk" PRIMARY KEY("organizacion_id","serie")
);
--> statement-breakpoint
CREATE TABLE "credenciales_servicio" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organizacion_id" uuid NOT NULL,
	"nombre" text NOT NULL,
	"prefijo" text NOT NULL,
	"secreto_hash" text NOT NULL,
	"permisos" text[] NOT NULL,
	"expira_en" timestamp with time zone,
	"revocada_en" timestamp with time zone,
	"ultimo_uso_en" timestamp with time zone,
	"creada_por" uuid,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "credenciales_servicio_prefijo_unique" UNIQUE("prefijo")
);
--> statement-breakpoint
CREATE TABLE "cuotas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organizacion_id" uuid NOT NULL,
	"proyecto_id" uuid NOT NULL,
	"presupuesto_id" uuid,
	"numero" integer NOT NULL,
	"descripcion" text NOT NULL,
	"porcentaje" numeric(7, 4),
	"moneda" text NOT NULL,
	"neto_pactado" numeric(18, 4) NOT NULL,
	"impuesto_pactado" numeric(18, 4) NOT NULL,
	"total_pactado" numeric(18, 4) NOT NULL,
	"fecha_prevista" date,
	"anulada_en" timestamp with time zone,
	"anulada_motivo" text,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cuotas_numero_unico" UNIQUE("proyecto_id","numero"),
	CONSTRAINT "cuotas_moneda" CHECK ("cuotas"."moneda" in ('CLP', 'UF', 'USD')),
	CONSTRAINT "cuotas_cuadra" CHECK ("cuotas"."neto_pactado" > 0 and "cuotas"."impuesto_pactado" >= 0 and "cuotas"."total_pactado" = "cuotas"."neto_pactado" + "cuotas"."impuesto_pactado")
);
--> statement-breakpoint
CREATE TABLE "documento_versiones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"documento_id" uuid NOT NULL,
	"numero" integer NOT NULL,
	"clave_almacen" text NOT NULL,
	"nombre_archivo" text NOT NULL,
	"tipo_mime" text NOT NULL,
	"bytes" bigint NOT NULL,
	"sha256" text NOT NULL,
	"subido_por" uuid,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "documento_versiones_claveAlmacen_unique" UNIQUE("clave_almacen"),
	CONSTRAINT "documento_versiones_numero" UNIQUE("documento_id","numero")
);
--> statement-breakpoint
CREATE TABLE "documentos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organizacion_id" uuid NOT NULL,
	"proyecto_id" uuid,
	"oportunidad_id" uuid,
	"ambito" text DEFAULT 'proyecto' NOT NULL,
	"titulo" text NOT NULL,
	"categoria" text DEFAULT 'documento' NOT NULL,
	"enlace" text,
	"archivado_en" timestamp with time zone,
	"creado_por" uuid,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "documentos_ambito" CHECK ("documentos"."ambito" in ('proyecto', 'comercial', 'finanzas'))
);
--> statement-breakpoint
CREATE TABLE "entregable_revisiones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entregable_id" uuid NOT NULL,
	"numero" integer NOT NULL,
	"resultado" text NOT NULL,
	"observaciones" text,
	"autor_id" uuid,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "entregable_revisiones_numero" UNIQUE("entregable_id","numero")
);
--> statement-breakpoint
CREATE TABLE "entregables" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"proyecto_id" uuid NOT NULL,
	"nombre" text NOT NULL,
	"estado" text DEFAULT 'pendiente' NOT NULL,
	"vence" date,
	"documento_id" uuid,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "entregables_estado" CHECK ("entregables"."estado" in ('pendiente', 'en_revision', 'observado', 'aprobado', 'entregado'))
);
--> statement-breakpoint
CREATE TABLE "gastos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organizacion_id" uuid NOT NULL,
	"tipo" text NOT NULL,
	"concepto" text NOT NULL,
	"proyecto_id" uuid,
	"participante_id" uuid,
	"moneda" text NOT NULL,
	"monto" numeric(18, 4) NOT NULL,
	"fecha" date NOT NULL,
	"vence" date,
	"estado" text DEFAULT 'pendiente' NOT NULL,
	"pagado_fecha" date,
	"pagado_referencia" text,
	"creado_por" uuid,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gastos_tipo" CHECK ("gastos"."tipo" in ('proyecto', 'fijo', 'rendicion')),
	CONSTRAINT "gastos_estado" CHECK ("gastos"."estado" in ('pendiente', 'aprobado', 'pagado', 'rechazado')),
	CONSTRAINT "gastos_moneda" CHECK ("gastos"."moneda" in ('CLP', 'UF', 'USD')),
	CONSTRAINT "gastos_positivo" CHECK ("gastos"."monto" > 0),
	CONSTRAINT "gastos_pago_respaldado" CHECK ("gastos"."estado" <> 'pagado' or ("gastos"."pagado_fecha" is not null and "gastos"."pagado_referencia" is not null))
);
--> statement-breakpoint
CREATE TABLE "hitos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"proyecto_id" uuid NOT NULL,
	"nombre" text NOT NULL,
	"fecha" date NOT NULL,
	"cumplido_en" date,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "idempotencia" (
	"organizacion_id" uuid NOT NULL,
	"actor" text NOT NULL,
	"clave" text NOT NULL,
	"huella" text NOT NULL,
	"estado_http" integer NOT NULL,
	"respuesta" jsonb NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "idempotencia_organizacion_id_actor_clave_pk" PRIMARY KEY("organizacion_id","actor","clave")
);
--> statement-breakpoint
CREATE TABLE "importacion_registros" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"importacion_id" uuid NOT NULL,
	"tablero_id" text DEFAULT '' NOT NULL,
	"elemento_id" text DEFAULT '' NOT NULL,
	"codigo" text,
	"codigo_normalizado" text,
	"nombre" text NOT NULL,
	"estado_origen" text,
	"cliente_origen" text,
	"original" jsonb NOT NULL,
	"estado" text DEFAULT 'pendiente' NOT NULL,
	"proyecto_id" uuid,
	"nota" text,
	CONSTRAINT "importacion_registros_estado" CHECK ("importacion_registros"."estado" in ('pendiente', 'conciliado', 'descartado'))
);
--> statement-breakpoint
CREATE TABLE "importaciones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organizacion_id" uuid NOT NULL,
	"fuente" text NOT NULL,
	"archivo" text NOT NULL,
	"sha256" text NOT NULL,
	"total_filas" integer NOT NULL,
	"excluidas" integer NOT NULL,
	"creado_por" uuid,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "importaciones_archivo_unico" UNIQUE("organizacion_id","sha256")
);
--> statement-breakpoint
CREATE TABLE "intentos_acceso" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"clave" text NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "liquidacion_pagos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"parte_id" uuid NOT NULL,
	"fecha" date NOT NULL,
	"monto" numeric(18, 4) NOT NULL,
	"referencia" text NOT NULL,
	"registrado_por" uuid,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "liquidacion_pagos_referencia" UNIQUE("parte_id","referencia"),
	CONSTRAINT "liquidacion_pagos_positivo" CHECK ("liquidacion_pagos"."monto" > 0)
);
--> statement-breakpoint
CREATE TABLE "liquidacion_partes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"liquidacion_id" uuid NOT NULL,
	"participante_id" uuid NOT NULL,
	"porcentaje" numeric(7, 4) NOT NULL,
	"monto_correspondiente" numeric(18, 4) NOT NULL,
	CONSTRAINT "liquidacion_partes_unica" UNIQUE("liquidacion_id","participante_id")
);
--> statement-breakpoint
CREATE TABLE "liquidaciones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organizacion_id" uuid NOT NULL,
	"proyecto_id" uuid NOT NULL,
	"aplicacion_id" uuid NOT NULL,
	"acuerdo_id" uuid NOT NULL,
	"moneda" text NOT NULL,
	"base_neta" numeric(18, 4) NOT NULL,
	"creado_por" uuid,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "liquidaciones_una_por_aplicacion" UNIQUE("aplicacion_id"),
	CONSTRAINT "liquidaciones_moneda" CHECK ("liquidaciones"."moneda" in ('CLP', 'UF', 'USD'))
);
--> statement-breakpoint
CREATE TABLE "membresias" (
	"organizacion_id" uuid NOT NULL,
	"usuario_id" uuid NOT NULL,
	"roles" text[] NOT NULL,
	"activa" boolean DEFAULT true NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "membresias_organizacion_id_usuario_id_pk" PRIMARY KEY("organizacion_id","usuario_id"),
	CONSTRAINT "membresias_con_rol" CHECK (cardinality("membresias"."roles") > 0)
);
--> statement-breakpoint
CREATE TABLE "oportunidades" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organizacion_id" uuid NOT NULL,
	"cliente_id" uuid NOT NULL,
	"nombre" text NOT NULL,
	"tipo" text DEFAULT 'proyecto' NOT NULL,
	"es_licitacion" boolean DEFAULT false NOT NULL,
	"estado" text DEFAULT 'nueva' NOT NULL,
	"responsable_id" uuid,
	"origen" text,
	"alcance" text,
	"cierre_estimado" date,
	"motivo_perdida" text,
	"cerrada_en" timestamp with time zone,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "oportunidades_estado" CHECK ("oportunidades"."estado" in ('nueva', 'en_estudio', 'propuesta_enviada', 'pre_cierre', 'ganada', 'perdida')),
	CONSTRAINT "oportunidades_tipo" CHECK ("oportunidades"."tipo" in ('proyecto', 'ejecucion', 'mantencion')),
	CONSTRAINT "oportunidades_perdida_con_motivo" CHECK ("oportunidades"."estado" <> 'perdida' or "oportunidades"."motivo_perdida" is not null)
);
--> statement-breakpoint
CREATE TABLE "organizaciones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nombre" text NOT NULL,
	"es_demostracion" boolean DEFAULT false NOT NULL,
	"impuesto_puntos" numeric(7, 4) DEFAULT '19' NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "participantes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organizacion_id" uuid NOT NULL,
	"nombre" text NOT NULL,
	"tipo" text DEFAULT 'persona' NOT NULL,
	"usuario_id" uuid,
	"archivado_en" timestamp with time zone,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "participantes_nombre_unico" UNIQUE("organizacion_id","nombre"),
	CONSTRAINT "participantes_tipo" CHECK ("participantes"."tipo" in ('persona', 'empresa'))
);
--> statement-breakpoint
CREATE TABLE "plantilla_versiones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"plantilla_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"notas" text,
	"contenido" jsonb NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "plantilla_versiones_unica" UNIQUE("plantilla_id","version")
);
--> statement-breakpoint
CREATE TABLE "plantillas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organizacion_id" uuid NOT NULL,
	"nombre" text NOT NULL,
	"descripcion" text,
	"archivada_en" timestamp with time zone,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "plantillas_nombre_unico" UNIQUE("organizacion_id","nombre")
);
--> statement-breakpoint
CREATE TABLE "portal_acceso_proyectos" (
	"acceso_id" uuid NOT NULL,
	"proyecto_id" uuid NOT NULL,
	"cliente_id" uuid NOT NULL,
	CONSTRAINT "portal_acceso_proyectos_acceso_id_proyecto_id_pk" PRIMARY KEY("acceso_id","proyecto_id")
);
--> statement-breakpoint
CREATE TABLE "portal_accesos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organizacion_id" uuid NOT NULL,
	"cliente_id" uuid NOT NULL,
	"nombre" text NOT NULL,
	"correo" text NOT NULL,
	"token_hash" text NOT NULL,
	"expira_en" timestamp with time zone NOT NULL,
	"revocado_en" timestamp with time zone,
	"ultimo_uso_en" timestamp with time zone,
	"creado_por" uuid,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "portal_accesos_tokenHash_unique" UNIQUE("token_hash"),
	CONSTRAINT "portal_accesos_id_cliente" UNIQUE("id","cliente_id")
);
--> statement-breakpoint
CREATE TABLE "portal_sesiones" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"acceso_id" uuid NOT NULL,
	"expira_en" timestamp with time zone NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "presupuesto_hitos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"presupuesto_id" uuid NOT NULL,
	"numero" integer NOT NULL,
	"descripcion" text NOT NULL,
	"porcentaje" numeric(7, 4) NOT NULL,
	"dias_plazo" integer,
	CONSTRAINT "presupuesto_hitos_numero" UNIQUE("presupuesto_id","numero"),
	CONSTRAINT "presupuesto_hitos_porcentaje" CHECK ("presupuesto_hitos"."porcentaje" > 0 and "presupuesto_hitos"."porcentaje" <= 100)
);
--> statement-breakpoint
CREATE TABLE "presupuestos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organizacion_id" uuid NOT NULL,
	"oportunidad_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"estado" text DEFAULT 'borrador' NOT NULL,
	"moneda" text NOT NULL,
	"neto" numeric(18, 4) NOT NULL,
	"impuesto_puntos" numeric(7, 4) NOT NULL,
	"impuesto" numeric(18, 4) NOT NULL,
	"total" numeric(18, 4) NOT NULL,
	"vigente_hasta" date,
	"condiciones" text,
	"documento_version_id" uuid,
	"aprobado_en" timestamp with time zone,
	"aprobado_por" uuid,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "presupuestos_version_unica" UNIQUE("oportunidad_id","version"),
	CONSTRAINT "presupuestos_estado" CHECK ("presupuestos"."estado" in ('borrador', 'enviado', 'aprobado', 'rechazado', 'reemplazado')),
	CONSTRAINT "presupuestos_moneda" CHECK ("presupuestos"."moneda" in ('CLP', 'UF', 'USD')),
	CONSTRAINT "presupuestos_cuadra" CHECK ("presupuestos"."neto" > 0 and "presupuestos"."impuesto" >= 0 and "presupuestos"."total" = "presupuestos"."neto" + "presupuestos"."impuesto"),
	CONSTRAINT "presupuestos_clp_entero" CHECK ("presupuestos"."moneda" <> 'CLP' or ("presupuestos"."neto" = trunc("presupuestos"."neto") and "presupuestos"."impuesto" = trunc("presupuestos"."impuesto")))
);
--> statement-breakpoint
CREATE TABLE "propuestas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organizacion_id" uuid NOT NULL,
	"tipo" text NOT NULL,
	"proyecto_id" uuid,
	"datos" jsonb NOT NULL,
	"justificacion" text NOT NULL,
	"estado" text DEFAULT 'pendiente' NOT NULL,
	"actor_tipo" text NOT NULL,
	"actor_id" text,
	"actor_nombre" text NOT NULL,
	"resuelta_por" uuid,
	"resuelta_en" timestamp with time zone,
	"resolucion" text,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "propuestas_estado" CHECK ("propuestas"."estado" in ('pendiente', 'aprobada', 'rechazada'))
);
--> statement-breakpoint
CREATE TABLE "proyecto_fases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"proyecto_id" uuid NOT NULL,
	"orden" integer NOT NULL,
	"nombre" text NOT NULL,
	CONSTRAINT "proyecto_fases_orden" UNIQUE("proyecto_id","orden")
);
--> statement-breakpoint
CREATE TABLE "proyecto_miembros" (
	"proyecto_id" uuid NOT NULL,
	"usuario_id" uuid NOT NULL,
	"funcion" text,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "proyecto_miembros_proyecto_id_usuario_id_pk" PRIMARY KEY("proyecto_id","usuario_id")
);
--> statement-breakpoint
CREATE TABLE "proyectos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organizacion_id" uuid NOT NULL,
	"codigo" text NOT NULL,
	"codigo_normalizado" text NOT NULL,
	"nombre" text NOT NULL,
	"tipo" text DEFAULT 'proyecto' NOT NULL,
	"cliente_id" uuid NOT NULL,
	"oportunidad_id" uuid,
	"presupuesto_id" uuid,
	"plantilla_version_id" uuid,
	"estado" text DEFAULT 'en_desarrollo' NOT NULL,
	"estado_motivo" text,
	"fase_actual_id" uuid,
	"prioridad" text DEFAULT 'media' NOT NULL,
	"responsable_id" uuid,
	"alcance" text,
	"inicio" date,
	"termino_previsto" date,
	"cerrado_en" date,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "proyectos_codigo_unico" UNIQUE("organizacion_id","codigo_normalizado"),
	CONSTRAINT "proyectos_oportunidad_unica" UNIQUE("oportunidad_id"),
	CONSTRAINT "proyectos_id_cliente" UNIQUE("id","cliente_id"),
	CONSTRAINT "proyectos_estado" CHECK ("proyectos"."estado" in ('en_desarrollo', 'congelado', 'terminado', 'cancelado')),
	CONSTRAINT "proyectos_tipo" CHECK ("proyectos"."tipo" in ('proyecto', 'ejecucion', 'mantencion')),
	CONSTRAINT "proyectos_prioridad" CHECK ("proyectos"."prioridad" in ('baja', 'media', 'alta', 'critica'))
);
--> statement-breakpoint
CREATE TABLE "publicacion_documentos" (
	"publicacion_id" uuid NOT NULL,
	"documento_version_id" uuid NOT NULL,
	"titulo" text NOT NULL,
	CONSTRAINT "publicacion_documentos_publicacion_id_documento_version_id_pk" PRIMARY KEY("publicacion_id","documento_version_id")
);
--> statement-breakpoint
CREATE TABLE "publicaciones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"proyecto_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"contenido" jsonb NOT NULL,
	"publicado_por" uuid,
	"publicado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"retirada_en" timestamp with time zone,
	CONSTRAINT "publicaciones_version" UNIQUE("proyecto_id","version")
);
--> statement-breakpoint
CREATE TABLE "referencias_externas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organizacion_id" uuid NOT NULL,
	"sistema" text NOT NULL,
	"tablero_id" text DEFAULT '' NOT NULL,
	"elemento_id" text DEFAULT '' NOT NULL,
	"entidad" text NOT NULL,
	"entidad_id" uuid NOT NULL,
	"url" text,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "referencias_externas_origen" UNIQUE("organizacion_id","sistema","tablero_id","elemento_id")
);
--> statement-breakpoint
CREATE TABLE "seguimientos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"oportunidad_id" uuid NOT NULL,
	"detalle" text NOT NULL,
	"proxima_accion" text,
	"proxima_fecha" date,
	"autor_id" uuid,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sesiones" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"usuario_id" uuid NOT NULL,
	"organizacion_id" uuid NOT NULL,
	"expira_en" timestamp with time zone NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tarea_dependencias" (
	"tarea_id" uuid NOT NULL,
	"requiere_id" uuid NOT NULL,
	CONSTRAINT "tarea_dependencias_tarea_id_requiere_id_pk" PRIMARY KEY("tarea_id","requiere_id"),
	CONSTRAINT "tarea_dependencias_distintas" CHECK ("tarea_dependencias"."tarea_id" <> "tarea_dependencias"."requiere_id")
);
--> statement-breakpoint
CREATE TABLE "tareas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organizacion_id" uuid NOT NULL,
	"proyecto_id" uuid,
	"fase_id" uuid,
	"padre_id" uuid,
	"orden" integer DEFAULT 0 NOT NULL,
	"titulo" text NOT NULL,
	"detalle" text,
	"estado" text DEFAULT 'pendiente' NOT NULL,
	"prioridad" text DEFAULT 'media' NOT NULL,
	"responsable_id" uuid,
	"inicio" date,
	"vence" date,
	"completada_en" timestamp with time zone,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tareas_estado" CHECK ("tareas"."estado" in ('pendiente', 'en_curso', 'en_revision', 'bloqueada', 'completada', 'cancelada')),
	CONSTRAINT "tareas_prioridad" CHECK ("tareas"."prioridad" in ('baja', 'media', 'alta', 'critica')),
	CONSTRAINT "tareas_no_padre_de_si" CHECK ("tareas"."padre_id" is null or "tareas"."padre_id" <> "tareas"."id")
);
--> statement-breakpoint
CREATE TABLE "trabajos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tipo" text NOT NULL,
	"organizacion_id" uuid,
	"clave_idempotencia" text NOT NULL,
	"datos" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"estado" text DEFAULT 'en_cola' NOT NULL,
	"intentos" integer DEFAULT 0 NOT NULL,
	"max_intentos" integer DEFAULT 5 NOT NULL,
	"ejecutar_desde" timestamp with time zone DEFAULT now() NOT NULL,
	"bloqueado_hasta" timestamp with time zone,
	"resultado" text,
	"ultimo_error" text,
	"terminado_en" timestamp with time zone,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "trabajos_claveIdempotencia_unique" UNIQUE("clave_idempotencia"),
	CONSTRAINT "trabajos_estado" CHECK ("trabajos"."estado" in ('en_cola', 'ejecutando', 'correcto', 'revision_manual', 'descartado'))
);
--> statement-breakpoint
CREATE TABLE "usuarios" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"correo" text NOT NULL,
	"nombre" text NOT NULL,
	"clave_hash" text NOT NULL,
	"debe_cambiar_clave" boolean DEFAULT false NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "acuerdo_partes" ADD CONSTRAINT "acuerdo_partes_acuerdo_id_acuerdos_id_fk" FOREIGN KEY ("acuerdo_id") REFERENCES "public"."acuerdos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "acuerdo_partes" ADD CONSTRAINT "acuerdo_partes_participante_id_participantes_id_fk" FOREIGN KEY ("participante_id") REFERENCES "public"."participantes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "acuerdos" ADD CONSTRAINT "acuerdos_proyecto_id_proyectos_id_fk" FOREIGN KEY ("proyecto_id") REFERENCES "public"."proyectos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "acuerdos" ADD CONSTRAINT "acuerdos_creado_por_usuarios_id_fk" FOREIGN KEY ("creado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alertas" ADD CONSTRAINT "alertas_organizacion_id_organizaciones_id_fk" FOREIGN KEY ("organizacion_id") REFERENCES "public"."organizaciones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alertas" ADD CONSTRAINT "alertas_proyecto_id_proyectos_id_fk" FOREIGN KEY ("proyecto_id") REFERENCES "public"."proyectos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auditoria" ADD CONSTRAINT "auditoria_organizacion_id_organizaciones_id_fk" FOREIGN KEY ("organizacion_id") REFERENCES "public"."organizaciones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clientes" ADD CONSTRAINT "clientes_organizacion_id_organizaciones_id_fk" FOREIGN KEY ("organizacion_id") REFERENCES "public"."organizaciones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cobro_aplicaciones" ADD CONSTRAINT "cobro_aplicaciones_cobro_id_cobros_id_fk" FOREIGN KEY ("cobro_id") REFERENCES "public"."cobros"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cobro_aplicaciones" ADD CONSTRAINT "cobro_aplicaciones_cuota_id_cuotas_id_fk" FOREIGN KEY ("cuota_id") REFERENCES "public"."cuotas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cobros" ADD CONSTRAINT "cobros_organizacion_id_organizaciones_id_fk" FOREIGN KEY ("organizacion_id") REFERENCES "public"."organizaciones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cobros" ADD CONSTRAINT "cobros_cliente_id_clientes_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clientes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cobros" ADD CONSTRAINT "cobros_documento_id_documentos_id_fk" FOREIGN KEY ("documento_id") REFERENCES "public"."documentos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cobros" ADD CONSTRAINT "cobros_registrado_por_usuarios_id_fk" FOREIGN KEY ("registrado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contactos" ADD CONSTRAINT "contactos_cliente_id_clientes_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clientes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "correlativos" ADD CONSTRAINT "correlativos_organizacion_id_organizaciones_id_fk" FOREIGN KEY ("organizacion_id") REFERENCES "public"."organizaciones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "credenciales_servicio" ADD CONSTRAINT "credenciales_servicio_organizacion_id_organizaciones_id_fk" FOREIGN KEY ("organizacion_id") REFERENCES "public"."organizaciones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "credenciales_servicio" ADD CONSTRAINT "credenciales_servicio_creada_por_usuarios_id_fk" FOREIGN KEY ("creada_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cuotas" ADD CONSTRAINT "cuotas_organizacion_id_organizaciones_id_fk" FOREIGN KEY ("organizacion_id") REFERENCES "public"."organizaciones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cuotas" ADD CONSTRAINT "cuotas_proyecto_id_proyectos_id_fk" FOREIGN KEY ("proyecto_id") REFERENCES "public"."proyectos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cuotas" ADD CONSTRAINT "cuotas_presupuesto_id_presupuestos_id_fk" FOREIGN KEY ("presupuesto_id") REFERENCES "public"."presupuestos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documento_versiones" ADD CONSTRAINT "documento_versiones_documento_id_documentos_id_fk" FOREIGN KEY ("documento_id") REFERENCES "public"."documentos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documento_versiones" ADD CONSTRAINT "documento_versiones_subido_por_usuarios_id_fk" FOREIGN KEY ("subido_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documentos" ADD CONSTRAINT "documentos_organizacion_id_organizaciones_id_fk" FOREIGN KEY ("organizacion_id") REFERENCES "public"."organizaciones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documentos" ADD CONSTRAINT "documentos_proyecto_id_proyectos_id_fk" FOREIGN KEY ("proyecto_id") REFERENCES "public"."proyectos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documentos" ADD CONSTRAINT "documentos_oportunidad_id_oportunidades_id_fk" FOREIGN KEY ("oportunidad_id") REFERENCES "public"."oportunidades"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documentos" ADD CONSTRAINT "documentos_creado_por_usuarios_id_fk" FOREIGN KEY ("creado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entregable_revisiones" ADD CONSTRAINT "entregable_revisiones_entregable_id_entregables_id_fk" FOREIGN KEY ("entregable_id") REFERENCES "public"."entregables"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entregable_revisiones" ADD CONSTRAINT "entregable_revisiones_autor_id_usuarios_id_fk" FOREIGN KEY ("autor_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entregables" ADD CONSTRAINT "entregables_proyecto_id_proyectos_id_fk" FOREIGN KEY ("proyecto_id") REFERENCES "public"."proyectos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entregables" ADD CONSTRAINT "entregables_documento_id_documentos_id_fk" FOREIGN KEY ("documento_id") REFERENCES "public"."documentos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gastos" ADD CONSTRAINT "gastos_organizacion_id_organizaciones_id_fk" FOREIGN KEY ("organizacion_id") REFERENCES "public"."organizaciones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gastos" ADD CONSTRAINT "gastos_proyecto_id_proyectos_id_fk" FOREIGN KEY ("proyecto_id") REFERENCES "public"."proyectos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gastos" ADD CONSTRAINT "gastos_participante_id_participantes_id_fk" FOREIGN KEY ("participante_id") REFERENCES "public"."participantes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gastos" ADD CONSTRAINT "gastos_creado_por_usuarios_id_fk" FOREIGN KEY ("creado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hitos" ADD CONSTRAINT "hitos_proyecto_id_proyectos_id_fk" FOREIGN KEY ("proyecto_id") REFERENCES "public"."proyectos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "idempotencia" ADD CONSTRAINT "idempotencia_organizacion_id_organizaciones_id_fk" FOREIGN KEY ("organizacion_id") REFERENCES "public"."organizaciones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "importacion_registros" ADD CONSTRAINT "importacion_registros_importacion_id_importaciones_id_fk" FOREIGN KEY ("importacion_id") REFERENCES "public"."importaciones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "importacion_registros" ADD CONSTRAINT "importacion_registros_proyecto_id_proyectos_id_fk" FOREIGN KEY ("proyecto_id") REFERENCES "public"."proyectos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "importaciones" ADD CONSTRAINT "importaciones_organizacion_id_organizaciones_id_fk" FOREIGN KEY ("organizacion_id") REFERENCES "public"."organizaciones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "importaciones" ADD CONSTRAINT "importaciones_creado_por_usuarios_id_fk" FOREIGN KEY ("creado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "liquidacion_pagos" ADD CONSTRAINT "liquidacion_pagos_parte_id_liquidacion_partes_id_fk" FOREIGN KEY ("parte_id") REFERENCES "public"."liquidacion_partes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "liquidacion_pagos" ADD CONSTRAINT "liquidacion_pagos_registrado_por_usuarios_id_fk" FOREIGN KEY ("registrado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "liquidacion_partes" ADD CONSTRAINT "liquidacion_partes_liquidacion_id_liquidaciones_id_fk" FOREIGN KEY ("liquidacion_id") REFERENCES "public"."liquidaciones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "liquidacion_partes" ADD CONSTRAINT "liquidacion_partes_participante_id_participantes_id_fk" FOREIGN KEY ("participante_id") REFERENCES "public"."participantes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "liquidaciones" ADD CONSTRAINT "liquidaciones_organizacion_id_organizaciones_id_fk" FOREIGN KEY ("organizacion_id") REFERENCES "public"."organizaciones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "liquidaciones" ADD CONSTRAINT "liquidaciones_proyecto_id_proyectos_id_fk" FOREIGN KEY ("proyecto_id") REFERENCES "public"."proyectos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "liquidaciones" ADD CONSTRAINT "liquidaciones_aplicacion_id_cobro_aplicaciones_id_fk" FOREIGN KEY ("aplicacion_id") REFERENCES "public"."cobro_aplicaciones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "liquidaciones" ADD CONSTRAINT "liquidaciones_acuerdo_id_acuerdos_id_fk" FOREIGN KEY ("acuerdo_id") REFERENCES "public"."acuerdos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "liquidaciones" ADD CONSTRAINT "liquidaciones_creado_por_usuarios_id_fk" FOREIGN KEY ("creado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "membresias" ADD CONSTRAINT "membresias_organizacion_id_organizaciones_id_fk" FOREIGN KEY ("organizacion_id") REFERENCES "public"."organizaciones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "membresias" ADD CONSTRAINT "membresias_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oportunidades" ADD CONSTRAINT "oportunidades_organizacion_id_organizaciones_id_fk" FOREIGN KEY ("organizacion_id") REFERENCES "public"."organizaciones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oportunidades" ADD CONSTRAINT "oportunidades_cliente_id_clientes_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clientes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oportunidades" ADD CONSTRAINT "oportunidades_responsable_id_usuarios_id_fk" FOREIGN KEY ("responsable_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "participantes" ADD CONSTRAINT "participantes_organizacion_id_organizaciones_id_fk" FOREIGN KEY ("organizacion_id") REFERENCES "public"."organizaciones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "participantes" ADD CONSTRAINT "participantes_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plantilla_versiones" ADD CONSTRAINT "plantilla_versiones_plantilla_id_plantillas_id_fk" FOREIGN KEY ("plantilla_id") REFERENCES "public"."plantillas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plantillas" ADD CONSTRAINT "plantillas_organizacion_id_organizaciones_id_fk" FOREIGN KEY ("organizacion_id") REFERENCES "public"."organizaciones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portal_acceso_proyectos" ADD CONSTRAINT "portal_acceso_mismo_cliente" FOREIGN KEY ("acceso_id","cliente_id") REFERENCES "public"."portal_accesos"("id","cliente_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portal_acceso_proyectos" ADD CONSTRAINT "portal_proyecto_mismo_cliente" FOREIGN KEY ("proyecto_id","cliente_id") REFERENCES "public"."proyectos"("id","cliente_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portal_accesos" ADD CONSTRAINT "portal_accesos_organizacion_id_organizaciones_id_fk" FOREIGN KEY ("organizacion_id") REFERENCES "public"."organizaciones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portal_accesos" ADD CONSTRAINT "portal_accesos_cliente_id_clientes_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clientes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portal_accesos" ADD CONSTRAINT "portal_accesos_creado_por_usuarios_id_fk" FOREIGN KEY ("creado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portal_sesiones" ADD CONSTRAINT "portal_sesiones_acceso_id_portal_accesos_id_fk" FOREIGN KEY ("acceso_id") REFERENCES "public"."portal_accesos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presupuesto_hitos" ADD CONSTRAINT "presupuesto_hitos_presupuesto_id_presupuestos_id_fk" FOREIGN KEY ("presupuesto_id") REFERENCES "public"."presupuestos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presupuestos" ADD CONSTRAINT "presupuestos_organizacion_id_organizaciones_id_fk" FOREIGN KEY ("organizacion_id") REFERENCES "public"."organizaciones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presupuestos" ADD CONSTRAINT "presupuestos_oportunidad_id_oportunidades_id_fk" FOREIGN KEY ("oportunidad_id") REFERENCES "public"."oportunidades"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presupuestos" ADD CONSTRAINT "presupuestos_documento_version_id_documento_versiones_id_fk" FOREIGN KEY ("documento_version_id") REFERENCES "public"."documento_versiones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presupuestos" ADD CONSTRAINT "presupuestos_aprobado_por_usuarios_id_fk" FOREIGN KEY ("aprobado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "propuestas" ADD CONSTRAINT "propuestas_organizacion_id_organizaciones_id_fk" FOREIGN KEY ("organizacion_id") REFERENCES "public"."organizaciones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "propuestas" ADD CONSTRAINT "propuestas_proyecto_id_proyectos_id_fk" FOREIGN KEY ("proyecto_id") REFERENCES "public"."proyectos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "propuestas" ADD CONSTRAINT "propuestas_resuelta_por_usuarios_id_fk" FOREIGN KEY ("resuelta_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proyecto_fases" ADD CONSTRAINT "proyecto_fases_proyecto_id_proyectos_id_fk" FOREIGN KEY ("proyecto_id") REFERENCES "public"."proyectos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proyecto_miembros" ADD CONSTRAINT "proyecto_miembros_proyecto_id_proyectos_id_fk" FOREIGN KEY ("proyecto_id") REFERENCES "public"."proyectos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proyecto_miembros" ADD CONSTRAINT "proyecto_miembros_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proyectos" ADD CONSTRAINT "proyectos_organizacion_id_organizaciones_id_fk" FOREIGN KEY ("organizacion_id") REFERENCES "public"."organizaciones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proyectos" ADD CONSTRAINT "proyectos_cliente_id_clientes_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clientes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proyectos" ADD CONSTRAINT "proyectos_oportunidad_id_oportunidades_id_fk" FOREIGN KEY ("oportunidad_id") REFERENCES "public"."oportunidades"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proyectos" ADD CONSTRAINT "proyectos_presupuesto_id_presupuestos_id_fk" FOREIGN KEY ("presupuesto_id") REFERENCES "public"."presupuestos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proyectos" ADD CONSTRAINT "proyectos_plantilla_version_id_plantilla_versiones_id_fk" FOREIGN KEY ("plantilla_version_id") REFERENCES "public"."plantilla_versiones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proyectos" ADD CONSTRAINT "proyectos_fase_actual_id_proyecto_fases_id_fk" FOREIGN KEY ("fase_actual_id") REFERENCES "public"."proyecto_fases"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proyectos" ADD CONSTRAINT "proyectos_responsable_id_usuarios_id_fk" FOREIGN KEY ("responsable_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "publicacion_documentos" ADD CONSTRAINT "publicacion_documentos_publicacion_id_publicaciones_id_fk" FOREIGN KEY ("publicacion_id") REFERENCES "public"."publicaciones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "publicacion_documentos" ADD CONSTRAINT "publicacion_documentos_documento_version_id_documento_versiones_id_fk" FOREIGN KEY ("documento_version_id") REFERENCES "public"."documento_versiones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "publicaciones" ADD CONSTRAINT "publicaciones_proyecto_id_proyectos_id_fk" FOREIGN KEY ("proyecto_id") REFERENCES "public"."proyectos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "publicaciones" ADD CONSTRAINT "publicaciones_publicado_por_usuarios_id_fk" FOREIGN KEY ("publicado_por") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referencias_externas" ADD CONSTRAINT "referencias_externas_organizacion_id_organizaciones_id_fk" FOREIGN KEY ("organizacion_id") REFERENCES "public"."organizaciones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seguimientos" ADD CONSTRAINT "seguimientos_oportunidad_id_oportunidades_id_fk" FOREIGN KEY ("oportunidad_id") REFERENCES "public"."oportunidades"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seguimientos" ADD CONSTRAINT "seguimientos_autor_id_usuarios_id_fk" FOREIGN KEY ("autor_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sesiones" ADD CONSTRAINT "sesiones_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sesiones" ADD CONSTRAINT "sesiones_organizacion_id_organizaciones_id_fk" FOREIGN KEY ("organizacion_id") REFERENCES "public"."organizaciones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tarea_dependencias" ADD CONSTRAINT "tarea_dependencias_tarea_id_tareas_id_fk" FOREIGN KEY ("tarea_id") REFERENCES "public"."tareas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tarea_dependencias" ADD CONSTRAINT "tarea_dependencias_requiere_id_tareas_id_fk" FOREIGN KEY ("requiere_id") REFERENCES "public"."tareas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tareas" ADD CONSTRAINT "tareas_organizacion_id_organizaciones_id_fk" FOREIGN KEY ("organizacion_id") REFERENCES "public"."organizaciones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tareas" ADD CONSTRAINT "tareas_proyecto_id_proyectos_id_fk" FOREIGN KEY ("proyecto_id") REFERENCES "public"."proyectos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tareas" ADD CONSTRAINT "tareas_fase_id_proyecto_fases_id_fk" FOREIGN KEY ("fase_id") REFERENCES "public"."proyecto_fases"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tareas" ADD CONSTRAINT "tareas_padre_id_tareas_id_fk" FOREIGN KEY ("padre_id") REFERENCES "public"."tareas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tareas" ADD CONSTRAINT "tareas_responsable_id_usuarios_id_fk" FOREIGN KEY ("responsable_id") REFERENCES "public"."usuarios"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trabajos" ADD CONSTRAINT "trabajos_organizacion_id_organizaciones_id_fk" FOREIGN KEY ("organizacion_id") REFERENCES "public"."organizaciones"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "alertas_clave_abierta" ON "alertas" USING btree ("organizacion_id","clave") WHERE "alertas"."resuelta_en" is null;--> statement-breakpoint
CREATE INDEX "auditoria_organizacion_id_creado_en_index" ON "auditoria" USING btree ("organizacion_id","creado_en");--> statement-breakpoint
CREATE INDEX "auditoria_proyecto_id_creado_en_index" ON "auditoria" USING btree ("proyecto_id","creado_en");--> statement-breakpoint
CREATE INDEX "auditoria_entidad_entidad_id_index" ON "auditoria" USING btree ("entidad","entidad_id");--> statement-breakpoint
CREATE UNIQUE INDEX "clientes_rut_unico" ON "clientes" USING btree ("organizacion_id","rut") WHERE "clientes"."rut" is not null;--> statement-breakpoint
CREATE INDEX "clientes_organizacion_id_nombre_index" ON "clientes" USING btree ("organizacion_id","nombre");--> statement-breakpoint
CREATE INDEX "cobro_aplicaciones_cuota_id_index" ON "cobro_aplicaciones" USING btree ("cuota_id");--> statement-breakpoint
CREATE UNIQUE INDEX "cobros_referencia_unica" ON "cobros" USING btree ("organizacion_id","cliente_id","origen","referencia") WHERE "cobros"."anulado_en" is null;--> statement-breakpoint
CREATE INDEX "cobros_organizacion_id_fecha_index" ON "cobros" USING btree ("organizacion_id","fecha");--> statement-breakpoint
CREATE INDEX "contactos_cliente_id_index" ON "contactos" USING btree ("cliente_id");--> statement-breakpoint
CREATE INDEX "cuotas_organizacion_id_fecha_prevista_index" ON "cuotas" USING btree ("organizacion_id","fecha_prevista");--> statement-breakpoint
CREATE INDEX "documentos_proyecto_id_index" ON "documentos" USING btree ("proyecto_id");--> statement-breakpoint
CREATE INDEX "documentos_oportunidad_id_index" ON "documentos" USING btree ("oportunidad_id");--> statement-breakpoint
CREATE INDEX "entregables_proyecto_id_index" ON "entregables" USING btree ("proyecto_id");--> statement-breakpoint
CREATE INDEX "gastos_organizacion_id_estado_index" ON "gastos" USING btree ("organizacion_id","estado");--> statement-breakpoint
CREATE INDEX "hitos_proyecto_id_index" ON "hitos" USING btree ("proyecto_id");--> statement-breakpoint
CREATE INDEX "importacion_registros_importacion_id_index" ON "importacion_registros" USING btree ("importacion_id");--> statement-breakpoint
CREATE INDEX "importacion_registros_codigo_normalizado_index" ON "importacion_registros" USING btree ("codigo_normalizado");--> statement-breakpoint
CREATE INDEX "intentos_acceso_clave_creado_en_index" ON "intentos_acceso" USING btree ("clave","creado_en");--> statement-breakpoint
CREATE INDEX "liquidacion_pagos_parte_id_index" ON "liquidacion_pagos" USING btree ("parte_id");--> statement-breakpoint
CREATE INDEX "liquidaciones_proyecto_id_index" ON "liquidaciones" USING btree ("proyecto_id");--> statement-breakpoint
CREATE INDEX "oportunidades_organizacion_id_estado_index" ON "oportunidades" USING btree ("organizacion_id","estado");--> statement-breakpoint
CREATE INDEX "oportunidades_cliente_id_index" ON "oportunidades" USING btree ("cliente_id");--> statement-breakpoint
CREATE INDEX "portal_sesiones_acceso_id_index" ON "portal_sesiones" USING btree ("acceso_id");--> statement-breakpoint
CREATE UNIQUE INDEX "presupuestos_un_aprobado" ON "presupuestos" USING btree ("oportunidad_id") WHERE "presupuestos"."estado" = 'aprobado';--> statement-breakpoint
CREATE INDEX "propuestas_organizacion_id_estado_index" ON "propuestas" USING btree ("organizacion_id","estado");--> statement-breakpoint
CREATE INDEX "proyectos_organizacion_id_estado_index" ON "proyectos" USING btree ("organizacion_id","estado");--> statement-breakpoint
CREATE INDEX "referencias_externas_entidad_entidad_id_index" ON "referencias_externas" USING btree ("entidad","entidad_id");--> statement-breakpoint
CREATE INDEX "seguimientos_oportunidad_id_index" ON "seguimientos" USING btree ("oportunidad_id");--> statement-breakpoint
CREATE INDEX "sesiones_usuario_id_index" ON "sesiones" USING btree ("usuario_id");--> statement-breakpoint
CREATE INDEX "tareas_proyecto_id_index" ON "tareas" USING btree ("proyecto_id");--> statement-breakpoint
CREATE INDEX "tareas_organizacion_id_estado_vence_index" ON "tareas" USING btree ("organizacion_id","estado","vence");--> statement-breakpoint
CREATE INDEX "tareas_responsable_id_index" ON "tareas" USING btree ("responsable_id");--> statement-breakpoint
CREATE INDEX "trabajos_estado_ejecutar_desde_index" ON "trabajos" USING btree ("estado","ejecutar_desde");--> statement-breakpoint
CREATE UNIQUE INDEX "usuarios_correo_unico" ON "usuarios" USING btree (lower("correo"));