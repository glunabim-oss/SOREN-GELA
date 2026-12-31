-- Clasifica los eventos anteriores. Solo se completa la columna nueva; el hecho registrado no cambia.
ALTER TABLE auditoria DISABLE TRIGGER auditoria_inmutable;
--> statement-breakpoint
UPDATE auditoria x SET
  visibilidad = CASE
    WHEN x.entidad IN ('cobro','cuota','acuerdo','liquidacion','gasto','participante') THEN 'finanzas.leer'
    WHEN x.entidad IN ('cliente','oportunidad','presupuesto') THEN 'comercial.leer'
    WHEN x.entidad = 'documento' THEN COALESCE((SELECT CASE d.ambito WHEN 'proyecto' THEN 'proyectos.leer' WHEN 'comercial' THEN 'comercial.leer' ELSE 'finanzas.leer' END FROM documentos d WHERE d.id::text = x.entidad_id), 'finanzas.leer')
    WHEN x.entidad = 'propuesta' THEN COALESCE((SELECT CASE WHEN p.tipo LIKE 'cuota.%' THEN 'finanzas.leer' WHEN p.proyecto_id IS NULL THEN 'direccion.leer' ELSE 'proyectos.leer' END FROM propuestas p WHERE p.id::text = x.entidad_id), 'finanzas.leer')
    WHEN x.entidad IN ('proyecto','tarea','hito','entregable','publicacion','portal_acceso','plantilla') THEN 'proyectos.leer'
    WHEN x.entidad IN ('usuario','credencial','organizacion','importacion','importacion_registro','trabajo') THEN 'direccion.leer'
    ELSE 'configuracion.administrar' END,
  visibilidad_cambios = CASE WHEN x.accion = 'proyecto.adjudicar' THEN 'comercial.leer' END;
--> statement-breakpoint
ALTER TABLE auditoria ENABLE TRIGGER auditoria_inmutable;
--> statement-breakpoint
-- Caja: una fila por parte aplicada, para que un cobro que paga cuotas de varios proyectos se atribuya a cada uno.
CREATE OR REPLACE VIEW flujo_caja AS
SELECT 'cobro' AS origen, a.id, c.organizacion_id, c.fecha, c.moneda, a.monto_cobro AS importe,
       'Cobro a ' || cl.nombre AS detalle, c.referencia, q.proyecto_id
FROM cobros c JOIN cobro_aplicaciones a ON a.cobro_id = c.id JOIN cuotas q ON q.id = a.cuota_id JOIN clientes cl ON cl.id = c.cliente_id WHERE c.anulado_en IS NULL
UNION ALL
SELECT 'liquidacion', lp.id, l.organizacion_id, lp.fecha, l.moneda, -lp.monto, 'Liquidación a ' || p.nombre, lp.referencia, l.proyecto_id
FROM liquidacion_pagos lp JOIN liquidacion_partes pa ON pa.id = lp.parte_id JOIN liquidaciones l ON l.id = pa.liquidacion_id JOIN participantes p ON p.id = pa.participante_id
UNION ALL
SELECT 'gasto', g.id, g.organizacion_id, g.pagado_fecha, g.moneda, -g.monto, g.concepto, g.pagado_referencia, g.proyecto_id
FROM gastos g WHERE g.estado = 'pagado';
--> statement-breakpoint
-- Los hechos financieros no se modifican ni se borran, tampoco por un error de programación o una consulta directa.
CREATE TRIGGER cobro_aplicaciones_inmutable BEFORE UPDATE OR DELETE ON cobro_aplicaciones FOR EACH ROW EXECUTE FUNCTION impedir_cambios();
--> statement-breakpoint
CREATE TRIGGER liquidaciones_inmutable BEFORE UPDATE OR DELETE ON liquidaciones FOR EACH ROW EXECUTE FUNCTION impedir_cambios();
--> statement-breakpoint
CREATE TRIGGER liquidacion_partes_inmutable BEFORE UPDATE OR DELETE ON liquidacion_partes FOR EACH ROW EXECUTE FUNCTION impedir_cambios();
--> statement-breakpoint
CREATE TRIGGER liquidacion_pagos_inmutable BEFORE UPDATE OR DELETE ON liquidacion_pagos FOR EACH ROW EXECUTE FUNCTION impedir_cambios();
--> statement-breakpoint
CREATE TRIGGER acuerdos_inmutable BEFORE UPDATE OR DELETE ON acuerdos FOR EACH ROW EXECUTE FUNCTION impedir_cambios();
--> statement-breakpoint
CREATE TRIGGER acuerdo_partes_inmutable BEFORE UPDATE OR DELETE ON acuerdo_partes FOR EACH ROW EXECUTE FUNCTION impedir_cambios();
--> statement-breakpoint
CREATE FUNCTION impedir_borrado() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Los registros de % no se borran: se anulan o rechazan', TG_TABLE_NAME;
END $$;
--> statement-breakpoint
CREATE TRIGGER cobros_sin_borrado BEFORE DELETE ON cobros FOR EACH ROW EXECUTE FUNCTION impedir_borrado();
--> statement-breakpoint
CREATE TRIGGER cuotas_sin_borrado BEFORE DELETE ON cuotas FOR EACH ROW EXECUTE FUNCTION impedir_borrado();
--> statement-breakpoint
CREATE TRIGGER gastos_sin_borrado BEFORE DELETE ON gastos FOR EACH ROW EXECUTE FUNCTION impedir_borrado();
--> statement-breakpoint
CREATE TRIGGER auditoria_sin_vaciado BEFORE TRUNCATE ON auditoria FOR EACH STATEMENT EXECUTE FUNCTION impedir_borrado();
--> statement-breakpoint
CREATE TRIGGER cobros_sin_vaciado BEFORE TRUNCATE ON cobros FOR EACH STATEMENT EXECUTE FUNCTION impedir_borrado();
--> statement-breakpoint
CREATE FUNCTION proteger_cuota() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW.proyecto_id, NEW.presupuesto_id, NEW.numero, NEW.moneda, NEW.neto_pactado, NEW.impuesto_pactado, NEW.total_pactado)
     IS DISTINCT FROM (OLD.proyecto_id, OLD.presupuesto_id, OLD.numero, OLD.moneda, OLD.neto_pactado, OLD.impuesto_pactado, OLD.total_pactado) THEN
    RAISE EXCEPTION 'Lo pactado en una cuota no se modifica';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER cuota_pactada_inmutable BEFORE UPDATE ON cuotas FOR EACH ROW EXECUTE FUNCTION proteger_cuota();
--> statement-breakpoint
-- El proceso del portal solo puede dejar constancia de acciones de clientes, no hacerse pasar por una persona de la empresa.
CREATE FUNCTION limitar_auditoria_del_portal() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF current_user LIKE '%\_portal' AND (NEW.actor_tipo <> 'cliente' OR NEW.entidad <> 'portal_acceso') THEN
    RAISE EXCEPTION 'El portal solo registra acciones de clientes' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER auditoria_del_portal BEFORE INSERT ON auditoria FOR EACH ROW EXECUTE FUNCTION limitar_auditoria_del_portal();
--> statement-breakpoint
-- Los procesos informan fallos y latidos por estas funciones: ninguno necesita leer ni escribir las tablas de soporte.
CREATE FUNCTION registrar_incidente(p_huella text, p_codigo text, p_operacion text, p_superficie text, p_dependencia text, p_mensaje text, p_correlacion text,
  p_organizacion uuid, p_actor_tipo text, p_version text, p_revision text, p_ambiente text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  INSERT INTO public.incidentes (huella, codigo, operacion, superficie, dependencia, mensaje, correlacion, organizacion_id, actor_tipo, version, revision, ambiente)
  VALUES (left(p_huella, 64), left(p_codigo, 60), left(p_operacion, 80), left(p_superficie, 20), left(p_dependencia, 40), left(p_mensaje, 500), left(p_correlacion, 64), p_organizacion, left(p_actor_tipo, 20), left(p_version, 60), left(p_revision, 60), left(p_ambiente, 20))
  ON CONFLICT (huella) WHERE resuelto_en IS NULL
  DO UPDATE SET ocurrencias = public.incidentes.ocurrencias + 1, ultimo_en = now(), correlacion = excluded.correlacion, version = excluded.version, revision = excluded.revision;
$$;
--> statement-breakpoint
CREATE FUNCTION registrar_latido(p_id text, p_tipo text, p_version text, p_revision text, p_ambiente text, p_iniciado timestamptz, p_detalle jsonb, p_detenido boolean) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  INSERT INTO public.procesos (id, tipo, version, revision, ambiente, iniciado_en, detalle)
  VALUES (left(p_id, 120), left(p_tipo, 20), left(p_version, 60), left(p_revision, 60), left(p_ambiente, 20), p_iniciado, p_detalle)
  ON CONFLICT (id) DO UPDATE SET latido_en = now(), detalle = excluded.detalle, detenido_en = CASE WHEN p_detenido THEN now() END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION registrar_incidente(text, text, text, text, text, text, text, uuid, text, text, text, text), registrar_latido(text, text, text, text, text, timestamptz, jsonb, boolean) FROM PUBLIC;
