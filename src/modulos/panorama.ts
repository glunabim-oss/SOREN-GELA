import { sql } from "drizzle-orm";
import { abreviar, aTexto, aUnidades, type Moneda } from "@/dominio/dinero";
import { hoy, sumarDias } from "@/dominio/fechas";
import { proyectosEnObra, listarTareas } from "./operaciones";
import { type Actor, filas, puede, usuarioId } from "./nucleo";

/** El edificio de la entrada: un piso por área, solo con lo que la persona puede ver. Un área sin permiso no viaja. */
export interface Edificio {
  comercial?: { abiertas: { etapa: number; peso: number }[]; porCerrar: number; neto: string[]; atrasados: number };
  operaciones?: { proyectos: { fases: number; hechas: number; atraso: boolean }[]; enObra: number; pronto: number; atrasados: number; congelados: number };
  finanzas?: { meses: { entro: number; porEntrar: number; salio: number; porSalir: number }[]; proximo: string[]; vencido: string[] };
  direccion?: { pendientes: number; resuelve: boolean; alertas: number };
  tareas: { abiertas: number; atrasadas: number };
}
const ETAPAS = ["nueva", "en_estudio", "propuesta_enviada", "pre_cierre"];
type Monto = { moneda: Moneda; monto: string };
/** Las monedas nunca se suman entre sí: cada una queda con su total. */
function porMoneda(l: Monto[]): string[] {
  const m = new Map<Moneda, bigint>();
  for (const x of l) m.set(x.moneda, (m.get(x.moneda) ?? 0n) + aUnidades(x.monto));
  return [...m].map(([k, v]) => abreviar(aTexto(v), k));
}

async function comercial(a: Actor): Promise<Edificio["comercial"]> {
  const l = await filas<{ estado: string; moneda: Moneda | null; neto: string | null; proxima: string | null }>(sql`
    select o.estado, pr.moneda, pr.neto, s.proxima_fecha::text as proxima from oportunidades o
      left join lateral (select moneda, neto from presupuestos where oportunidad_id = o.id order by (estado = 'aprobado') desc, version desc limit 1) pr on true
      left join lateral (select proxima_fecha from seguimientos where oportunidad_id = o.id order by creado_en desc limit 1) s on true
    where o.organizacion_id = ${a.organizacionId} and o.estado not in ('ganada','perdida') order by o.creado_en desc limit 300`);
  const mayor = (m: Moneda | null) => Math.max(1, ...l.filter((x) => x.moneda === m).map((x) => Number(x.neto)));
  return { abiertas: l.map((x) => ({ etapa: Math.max(0, ETAPAS.indexOf(x.estado)), peso: x.neto ? Number(x.neto) / mayor(x.moneda) : 0 })), porCerrar: l.filter((x) => x.estado === "pre_cierre").length,
    neto: porMoneda(l.flatMap((x) => (x.moneda && x.neto ? [{ moneda: x.moneda, monto: x.neto }] : []))), atrasados: l.filter((x) => x.proxima && x.proxima < hoy()).length };
}
async function operaciones(a: Actor): Promise<Edificio["operaciones"]> {
  const l = await proyectosEnObra(a), obra = l.filter((p) => p.estado === "en_desarrollo"), dia = hoy(), limite = sumarDias(dia, 15);
  return { proyectos: obra.map((p) => ({ fases: p.fases.length, hechas: Math.max(0, p.fases.findIndex((f) => f.id === p.fase_actual_id)), atraso: p.atraso })), enObra: obra.length, congelados: l.length - obra.length,
    pronto: obra.filter((p) => p.termino_previsto && p.termino_previsto >= dia && p.termino_previsto <= limite).length, atrasados: obra.filter((p) => p.atraso).length };
}
/** Seis meses: dos atrás, el actual y tres adelante. Se dibuja la moneda con más movimiento; los textos incluyen todas. */
async function finanzas(a: Actor): Promise<Edificio["finanzas"]> {
  const o = a.organizacionId, dia = hoy(), [y, m] = [Number(dia.slice(0, 4)), Number(dia.slice(5, 7))];
  const mes = (n: number) => new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 10), indices = [-2, -1, 0, 1, 2, 3].map((n) => mes(n).slice(0, 7));
  const [l, deuda] = await Promise.all([
    filas<{ clase: "entro" | "porEntrar" | "salio" | "porSalir"; mes: string; moneda: Moneda; monto: string }>(sql`
      select x.clase, to_char(x.fecha, 'YYYY-MM') as mes, x.moneda, sum(x.monto)::numeric(18,4) as monto from (
        select case when importe > 0 then 'entro' else 'salio' end as clase, fecha, moneda, abs(importe) as monto from flujo_caja where organizacion_id = ${o}
        union all select 'porEntrar', fecha_prevista, moneda, total_pactado - cobrado from cuotas_situacion where organizacion_id = ${o} and anulada_en is null and cobrado < total_pactado
        union all select 'porSalir', coalesce(vence, fecha), moneda, monto from gastos where organizacion_id = ${o} and estado in ('pendiente','aprobado')
      ) x where x.fecha >= ${mes(-2)} and x.fecha < ${mes(4)} group by 1, 2, 3`),
    filas<Monto & { vencida: boolean }>(sql`select moneda, fecha_prevista < ${dia} as vencida, sum(total_pactado - cobrado)::numeric(18,4) as monto from cuotas_situacion
      where organizacion_id = ${o} and anulada_en is null and cobrado < total_pactado and fecha_prevista <= ${sumarDias(dia, 30)} group by 1, 2 order by 1`),
  ]);
  const veces = Map.groupBy(l, (x) => x.moneda), principal = [...veces].sort((p, q) => q[1].length - p[1].length)[0]?.[0], suyas = l.filter((x) => x.moneda === principal);
  const meses = indices.map((i) => { const de = (c: string) => Number(suyas.find((x) => x.mes === i && x.clase === c)?.monto ?? 0); return { entro: de("entro"), porEntrar: de("porEntrar"), salio: de("salio"), porSalir: de("porSalir") }; });
  const tope = Math.max(1, ...meses.flatMap((x) => [x.entro + x.porEntrar, x.salio + x.porSalir]));
  return { meses: meses.map((x) => ({ entro: x.entro / tope, porEntrar: x.porEntrar / tope, salio: x.salio / tope, porSalir: x.porSalir / tope })), proximo: porMoneda(deuda.filter((x) => !x.vencida)), vencido: porMoneda(deuda.filter((x) => x.vencida)) };
}
async function direccion(a: Actor): Promise<Edificio["direccion"]> {
  const [x] = await filas<{ pendientes: number; alertas: number }>(sql`select (select count(*)::int from propuestas where organizacion_id = ${a.organizacionId} and estado = 'pendiente') as pendientes,
    (select count(*)::int from alertas where organizacion_id = ${a.organizacionId} and resuelta_en is null and gravedad = 'alta' and permiso in (${sql.join([...a.permisos].map((p) => sql`${p}`), sql`, `)})) as alertas`);
  return { ...x!, resuelve: puede(a, "direccion.aprobar") };
}
export async function edificio(a: Actor): Promise<Edificio> {
  const mias = (atrasadas: boolean) => (usuarioId(a) && puede(a, "proyectos.leer") ? listarTareas(a, { mias: true, abiertas: true, atrasadas, porPagina: 1 }).then((p) => p.total) : 0);
  const [c, o, f, d, abiertas, atrasadas] = await Promise.all([puede(a, "comercial.leer") ? comercial(a) : undefined, puede(a, "proyectos.leer") ? operaciones(a) : undefined, puede(a, "finanzas.leer") ? finanzas(a) : undefined, puede(a, "direccion.leer") ? direccion(a) : undefined, mias(false), mias(true)]);
  return { comercial: c, operaciones: o, finanzas: f, direccion: d, tareas: { abiertas, atrasadas } };
}
