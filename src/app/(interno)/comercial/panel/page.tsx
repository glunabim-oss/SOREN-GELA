import Link from "next/link";
import { sql } from "drizzle-orm";
import { formatear, type Moneda } from "@/dominio/dinero";
import { etiqueta } from "@/dominio/estados";
import { indicadores } from "@/modulos/direccion";
import { filas } from "@/modulos/nucleo";
import { Encabezado, Fecha, Indicadores, Seccion, Tabla, Vacio } from "@/ui/base";
import { exigirSesion } from "@/web/sesion";

export const metadata = { title: "Panel comercial" };
export default async function Panel() {
  const { actor } = await exigirSesion("comercial.leer");
  const o = actor.organizacionId;
  const [ind, embudo, acciones, perdidas] = await Promise.all([
    indicadores(actor, "Comercial"),
    filas<{ id: string; n: number; montos: { moneda: Moneda; neto: string }[] | null }>(sql`with u as (select o.estado, o.id, pr.moneda, pr.neto from oportunidades o left join lateral (select moneda, neto from presupuestos where oportunidad_id = o.id order by (estado='aprobado') desc, version desc limit 1) pr on true where o.organizacion_id = ${o} and o.estado not in ('ganada','perdida'))
      select e.estado as id, (select count(*)::int from u where u.estado = e.estado) as n, (select json_agg(json_build_object('moneda', m.moneda, 'neto', m.neto::text)) from (select moneda, sum(neto) as neto from u where u.estado = e.estado and moneda is not null group by moneda order by moneda) m) as montos
      from unnest(array['nueva','en_estudio','propuesta_enviada','pre_cierre']) with ordinality e(estado, orden) order by e.orden`),
    filas<{ id: string; oportunidad_id: string; nombre: string; proxima_accion: string; proxima_fecha: string | null }>(sql`select * from (select distinct on (s.oportunidad_id) s.id, s.oportunidad_id, o.nombre, s.proxima_accion, s.proxima_fecha::text from seguimientos s join oportunidades o on o.id = s.oportunidad_id where o.organizacion_id = ${o} and o.estado not in ('ganada','perdida') order by s.oportunidad_id, s.creado_en desc) x where proxima_accion is not null order by proxima_fecha nulls last limit 10`),
    filas<{ id: string; nombre: string; motivo_perdida: string }>(sql`select id, nombre, motivo_perdida from oportunidades where organizacion_id = ${o} and estado = 'perdida' order by cerrada_en desc limit 5`),
  ]);
  return <><Encabezado titulo="Panel comercial" descripcion="Oportunidades en curso y próximos compromisos con clientes."><Link className="boton principal" href="/comercial/oportunidades">Ver oportunidades</Link></Encabezado>
    <Indicadores {...ind} />
    <div className="columnas"><Seccion titulo="Embudo" nota="Neto del último presupuesto de cada oportunidad abierta. Las monedas no se suman entre sí."><Tabla filas={embudo} vacio={null} columnas={[{ t: "Etapa", v: (e) => <Link className="titulo" href={`/comercial/oportunidades?estado=${e.id}`}>{etiqueta(e.id)}</Link> }, { t: "Oportunidades", num: true, v: (e) => e.n }, { t: "Neto presupuestado", num: true, v: (e) => e.montos?.map((m) => <div key={m.moneda}>{formatear(m.neto, m.moneda)}</div>) ?? <span className="tenue">Sin presupuestos</span> }]} /></Seccion>
      <div className="pila-g"><Seccion titulo="Próximas acciones">{acciones.length ? <ul className="lista">{acciones.map((a) => <li key={a.id}><div className="fila"><span>{a.proxima_accion}</span><Fecha v={a.proxima_fecha} vence /></div><Link className="menor" href={`/comercial/oportunidades?elemento=${a.oportunidad_id}`}>{a.nombre}</Link></li>)}</ul> : <Vacio titulo="Sin acciones pendientes">Registra un seguimiento con su próxima acción en cada oportunidad.</Vacio>}</Seccion>
        {perdidas.length > 0 && <Seccion titulo="Últimas perdidas"><ul className="lista">{perdidas.map((x) => <li key={x.id}><Link href={`/comercial/oportunidades?elemento=${x.id}`}>{x.nombre}</Link><span className="menor tenue">{x.motivo_perdida}</span></li>)}</ul></Seccion>}</div></div></>;
}
