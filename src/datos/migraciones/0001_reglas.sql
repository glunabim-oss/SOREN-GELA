CREATE EXTENSION IF NOT EXISTS unaccent;
--> statement-breakpoint
-- La auditoría solo admite inserciones.
CREATE FUNCTION impedir_cambios() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'La tabla % solo admite inserciones', TG_TABLE_NAME;
END $$;
--> statement-breakpoint
CREATE TRIGGER auditoria_inmutable BEFORE UPDATE OR DELETE ON auditoria FOR EACH ROW EXECUTE FUNCTION impedir_cambios();
--> statement-breakpoint
-- Un presupuesto aprobado conserva sus importes y su relación comercial.
CREATE FUNCTION proteger_presupuesto_aprobado() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.estado = 'aprobado' AND (NEW.estado, NEW.moneda, NEW.neto, NEW.impuesto_puntos, NEW.impuesto, NEW.total, NEW.oportunidad_id, NEW.version)
     IS DISTINCT FROM (OLD.estado, OLD.moneda, OLD.neto, OLD.impuesto_puntos, OLD.impuesto, OLD.total, OLD.oportunidad_id, OLD.version) THEN
    RAISE EXCEPTION 'Un presupuesto aprobado no se modifica: crea una versión nueva';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER presupuesto_aprobado_inmutable BEFORE UPDATE ON presupuestos FOR EACH ROW EXECUTE FUNCTION proteger_presupuesto_aprobado();
--> statement-breakpoint
-- Un cobro registrado solo puede anularse o recibir su documento de respaldo.
CREATE FUNCTION proteger_cobro() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW.monto, NEW.moneda, NEW.fecha, NEW.cliente_id, NEW.origen, NEW.referencia)
     IS DISTINCT FROM (OLD.monto, OLD.moneda, OLD.fecha, OLD.cliente_id, OLD.origen, OLD.referencia)
     OR (OLD.anulado_en IS NOT NULL AND NEW.anulado_en IS DISTINCT FROM OLD.anulado_en) THEN
    RAISE EXCEPTION 'Un cobro registrado no se modifica: anúlalo y registra uno nuevo';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER cobro_inmutable BEFORE UPDATE ON cobros FOR EACH ROW EXECUTE FUNCTION proteger_cobro();
--> statement-breakpoint
-- Situación de cada cuota: lo pactado y lo cobrado, siempre calculado desde los cobros vigentes.
CREATE VIEW cuotas_situacion AS
SELECT q.id, q.organizacion_id, q.proyecto_id, q.numero, q.descripcion, q.porcentaje, q.moneda,
       q.neto_pactado, q.impuesto_pactado, q.total_pactado, q.fecha_prevista, q.anulada_en, q.anulada_motivo,
       COALESCE(SUM(a.monto_cuota) FILTER (WHERE c.id IS NOT NULL), 0)::numeric(18,4) AS cobrado
FROM cuotas q
LEFT JOIN cobro_aplicaciones a ON a.cuota_id = q.id
LEFT JOIN cobros c ON c.id = a.cobro_id AND c.anulado_en IS NULL
GROUP BY q.id;
--> statement-breakpoint
-- Caja: solo movimientos efectivos. Se deriva de los hechos, no se digita aparte; una cuota prevista nunca aparece.
CREATE VIEW flujo_caja AS
SELECT 'cobro' AS origen, c.id, c.organizacion_id, c.fecha, c.moneda, c.monto AS importe,
       'Cobro a ' || cl.nombre AS detalle, c.referencia,
       (SELECT q.proyecto_id FROM cobro_aplicaciones a JOIN cuotas q ON q.id = a.cuota_id WHERE a.cobro_id = c.id LIMIT 1) AS proyecto_id
FROM cobros c JOIN clientes cl ON cl.id = c.cliente_id WHERE c.anulado_en IS NULL
UNION ALL
SELECT 'liquidacion', lp.id, l.organizacion_id, lp.fecha, l.moneda, -lp.monto, 'Liquidación a ' || p.nombre, lp.referencia, l.proyecto_id
FROM liquidacion_pagos lp JOIN liquidacion_partes pa ON pa.id = lp.parte_id JOIN liquidaciones l ON l.id = pa.liquidacion_id JOIN participantes p ON p.id = pa.participante_id
UNION ALL
SELECT 'gasto', g.id, g.organizacion_id, g.pagado_fecha, g.moneda, -g.monto, g.concepto, g.pagado_referencia, g.proyecto_id
FROM gastos g WHERE g.estado = 'pagado';
