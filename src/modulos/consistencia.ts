import { sql } from "drizzle-orm";
import { type Actor, exigir, filas } from "./nucleo";

/**
 * Comprobaciones de que los datos de negocio cuadren. Solo leen. Una diferencia no se corrige sola ni reiniciando un
 * proceso: se escala a la persona indicada, que decide con los registros a la vista.
 */
export const COMPROBACIONES = [
  { clave: "cuota_sobrecobrada", titulo: "Cuotas con más cobrado que pactado", area: "Finanzas", consulta: sql`select id from cuotas_situacion where cobrado > total_pactado` },
  { clave: "cobro_descuadrado", titulo: "Cobros cuya suma aplicada no es su importe", area: "Finanzas", consulta: sql`select c.id from cobros c left join cobro_aplicaciones a on a.cobro_id = c.id group by c.id having coalesce(sum(a.monto_cobro), 0) <> c.monto` },
  { clave: "cobro_de_otro_cliente", titulo: "Cobros aplicados a cuotas de otro cliente", area: "Finanzas", consulta: sql`select distinct c.id from cobros c join cobro_aplicaciones a on a.cobro_id = c.id join cuotas q on q.id = a.cuota_id join proyectos p on p.id = q.proyecto_id where p.cliente_id <> c.cliente_id` },
  { clave: "anulado_distribuido", titulo: "Cobros anulados que siguen distribuidos", area: "Finanzas", consulta: sql`select distinct c.id from cobros c join cobro_aplicaciones a on a.cobro_id = c.id join liquidaciones l on l.aplicacion_id = a.id where c.anulado_en is not null` },
  { clave: "liquidacion_descuadrada", titulo: "Liquidaciones cuyas partes no suman la base neta", area: "Finanzas", consulta: sql`select l.id from liquidaciones l left join liquidacion_partes p on p.liquidacion_id = l.id group by l.id having coalesce(sum(p.monto_correspondiente), 0) <> l.base_neta` },
  { clave: "participante_sobrepagado", titulo: "Participantes con más liquidado que lo que corresponde", area: "Finanzas", consulta: sql`select p.id from liquidacion_partes p join liquidacion_pagos g on g.parte_id = p.id group by p.id having sum(g.monto) > p.monto_correspondiente` },
  { clave: "neto_de_cuota_descuadrado", titulo: "Cuotas cobradas y distribuidas por completo cuyo neto repartido no es el pactado", area: "Finanzas", consulta: sql`
      select q.id from cuotas q join cobro_aplicaciones a on a.cuota_id = q.id join cobros c on c.id = a.cobro_id and c.anulado_en is null left join liquidaciones l on l.aplicacion_id = a.id
      group by q.id having sum(a.monto_cuota) = q.total_pactado and count(l.id) = count(a.id) and bool_and(c.moneda = q.moneda) and sum(l.base_neta) <> q.neto_pactado` },
  { clave: "cuotas_no_suman_presupuesto", titulo: "Proyectos cuyas cuotas no suman el presupuesto aprobado", area: "Finanzas", consulta: sql`select pr.id from presupuestos pr join cuotas q on q.presupuesto_id = pr.id group by pr.id having sum(q.total_pactado) <> pr.total or sum(q.neto_pactado) <> pr.neto` },
  { clave: "terminado_con_tareas", titulo: "Proyectos terminados con tareas abiertas", area: "Operaciones", consulta: sql`select distinct p.id from proyectos p join tareas t on t.proyecto_id = p.id where p.estado = 'terminado' and t.estado not in ('completada','cancelada')` },
  { clave: "ganada_sin_proyecto", titulo: "Oportunidades ganadas sin proyecto", area: "Comercial", consulta: sql`select o.id from oportunidades o where o.estado = 'ganada' and not exists (select 1 from proyectos p where p.oportunidad_id = o.id)` },
  { clave: "proyecto_sin_adjudicacion", titulo: "Proyectos cuya oportunidad no figura ganada", area: "Comercial", consulta: sql`select p.id from proyectos p join oportunidades o on o.id = p.oportunidad_id where o.estado <> 'ganada'` },
] as const;
export interface ResultadoConsistencia { clave: string; titulo: string; area: string; casos: number; ejemplos: string[] }

/** Entrega identificadores, nunca importes ni nombres: el detalle se abre en SOREN con los permisos del área. */
export async function comprobarConsistencia(): Promise<ResultadoConsistencia[]> {
  const r: ResultadoConsistencia[] = [];
  for (const { consulta, ...c } of COMPROBACIONES) {
    const ids = (await filas<{ id: string }>(sql`select id from (${consulta}) x order by id limit 1000`)).map((x) => x.id);
    r.push({ ...c, casos: ids.length, ejemplos: ids.slice(0, 5) });
  }
  return r;
}
export const verConsistencia = (a: Actor) => { exigir(a, "soporte.diagnosticar"); return comprobarConsistencia(); };
