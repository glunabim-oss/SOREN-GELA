import { sql } from "drizzle-orm";
import { abreviar, abreviarTotales, aTexto, aUnidades, formatear, type Moneda } from "@/dominio/dinero";
import { formarCodigo, normalizarCodigo, TIPOS_PROYECTO, type TipoProyecto } from "@/dominio/codigos";
import { hoy, sumarDias, ZONA } from "@/dominio/fechas";
import { type Actor, exigir, filas, proyectosVisibles, puede, usuarioId } from "./nucleo";
import { listarTareas, proyectosEnObra } from "./operaciones";

type Monto = { moneda: Moneda; monto: string };
export type Area = "comercial" | "operaciones" | "finanzas" | "direccion";
const n2 = sql`numeric(18,4)`;
/** Parte de `total` que representa `parte`, de 0 a 1 y con tres decimales. Solo sirve para dibujar. */
const razon = (parte: bigint, total: bigint) => (total > 0n ? Number((parte * 1000n) / total) / 1000 : 0);
const suma = (l: bigint[]) => l.reduce((s, x) => s + x, 0n);
/** La moneda con más registros va primero: es la que se dibuja en grande. Las demás se muestran aparte. */
const porMoneda = <T extends { moneda: Moneda }>(l: T[], peso: (x: T) => number) => [...Map.groupBy(l, (x) => x.moneda)].map(([moneda, suyas]) => ({ moneda, suyas, peso: suyas.reduce((s, x) => s + peso(x), 0) })).sort((a, b) => b.peso - a.peso || (a.moneda < b.moneda ? -1 : 1));

/* ---------- El edificio de la entrada ---------- */
/** Un piso por área, solo con lo que la persona puede ver. Un área sin permiso no viaja. */
export interface Edificio {
  comercial?: { abiertas: number; porCerrar: number; neto: string[]; atrasados: number };
  operaciones?: { enObra: number; pronto: number; atrasados: number; congelados: number; terminados: number };
  finanzas?: { cobrado: string[]; porCobrar: string[]; proximo: string[]; vencido: string[]; vencidas: number; porLiquidar: string[]; porDistribuir: number };
  direccion?: { pendientes: number; resuelve: boolean; alertas: number; generales: number; vencidas: number; desde: string | null };
  tareas: { abiertas: number; atrasadas: number };
}
async function comercial(a: Actor): Promise<Edificio["comercial"]> {
  const l = await filas<{ estado: string; moneda: Moneda | null; neto: string | null; atrasada: boolean }>(sql`
    select o.estado, pr.moneda, pr.neto, coalesce(s.proxima_fecha < ${hoy()}, false) as atrasada from oportunidades o
      left join lateral (select moneda, neto from presupuestos where oportunidad_id = o.id order by (estado = 'aprobado') desc, version desc limit 1) pr on true
      left join lateral (select proxima_fecha from seguimientos where oportunidad_id = o.id order by creado_en desc limit 1) s on true
    where o.organizacion_id = ${a.organizacionId} and o.estado not in ('ganada','perdida')`);
  return { abiertas: l.length, porCerrar: l.filter((x) => x.estado === "pre_cierre").length, neto: abreviarTotales(l.flatMap((x) => (x.moneda && x.neto ? [{ moneda: x.moneda, monto: x.neto }] : []))), atrasados: l.filter((x) => x.atrasada).length };
}
async function operaciones(a: Actor): Promise<Edificio["operaciones"]> {
  const [l, [t]] = await Promise.all([proyectosEnObra(a), filas<{ n: number }>(sql`select count(*)::int as n from proyectos p where p.organizacion_id = ${a.organizacionId} and p.estado = 'terminado' and ${proyectosVisibles(a)}`)]);
  const obra = l.filter((p) => p.estado === "en_desarrollo"), dia = hoy(), limite = sumarDias(dia, 15);
  return { enObra: obra.length, congelados: l.length - obra.length, terminados: t!.n, atrasados: obra.filter((p) => p.atraso).length,
    pronto: obra.filter((p) => p.termino_previsto && p.termino_previsto >= dia && p.termino_previsto <= limite).length };
}
const partesDe = (a: Actor) => sql`liquidacion_partes pa join liquidaciones l on l.id = pa.liquidacion_id and l.organizacion_id = ${a.organizacionId} left join lateral (select coalesce(sum(monto), 0)::${n2} as liquidado from liquidacion_pagos where parte_id = pa.id) lp on true`;
const porDistribuir = (a: Actor) => sql`cobro_aplicaciones ca join cobros c on c.id = ca.cobro_id and c.organizacion_id = ${a.organizacionId} and c.anulado_en is null where not exists (select 1 from liquidaciones l where l.aplicacion_id = ca.id)`;
async function finanzas(a: Actor): Promise<Edificio["finanzas"]> {
  const dia = hoy(), [q, p, [d]] = await Promise.all([
    filas<{ moneda: Moneda; cobrado: string; pendiente: string; vencido: string; proximo: string; vencidas: number }>(sql`
      select moneda, sum(cobrado)::${n2} as cobrado, sum(total_pactado - cobrado)::${n2} as pendiente, coalesce(sum(total_pactado - cobrado) filter (where fecha_prevista < ${dia}), 0)::${n2} as vencido,
        coalesce(sum(total_pactado - cobrado) filter (where fecha_prevista between ${dia} and ${sumarDias(dia, 30)}), 0)::${n2} as proximo, count(*) filter (where fecha_prevista < ${dia} and cobrado < total_pactado)::int as vencidas
      from cuotas_situacion where organizacion_id = ${a.organizacionId} and anulada_en is null group by moneda`),
    filas<Monto>(sql`select l.moneda, sum(pa.monto_correspondiente - lp.liquidado)::${n2} as monto from ${partesDe(a)} group by l.moneda`),
    filas<{ n: number }>(sql`select count(*)::int as n from ${porDistribuir(a)}`),
  ]);
  const de = (k: "cobrado" | "pendiente" | "vencido" | "proximo") => abreviarTotales(q.filter((x) => Number(x[k]) > 0).map((x) => ({ moneda: x.moneda, monto: x[k] })));
  return { cobrado: de("cobrado"), porCobrar: de("pendiente"), vencido: de("vencido"), proximo: de("proximo"), vencidas: q.reduce((s, x) => s + x.vencidas, 0), porLiquidar: abreviarTotales(p.filter((x) => Number(x.monto) > 0)), porDistribuir: d!.n };
}
async function direccion(a: Actor): Promise<Edificio["direccion"]> {
  const o = a.organizacionId, dia = hoy();
  const [x] = await filas<{ pendientes: number; alertas: number; generales: number; vencidas: number; desde: string | null }>(sql`select (select count(*)::int from propuestas where organizacion_id = ${o} and estado = 'pendiente') as pendientes,
    (select count(*)::int from alertas where organizacion_id = ${o} and resuelta_en is null and gravedad = 'alta' and permiso in (${sql.join([...a.permisos].map((p) => sql`${p}`), sql`, `)})) as alertas, g.*
    from (select count(*)::int as generales, count(*) filter (where vence < ${dia})::int as vencidas, min(vence) filter (where vence < ${dia})::text as desde from tareas where organizacion_id = ${o} and proyecto_id is null and estado not in ('completada','cancelada')) g`);
  return { ...x!, resuelve: puede(a, "direccion.aprobar") };
}
export async function edificio(a: Actor): Promise<Edificio> {
  const mias = (atrasadas: boolean) => (usuarioId(a) && puede(a, "proyectos.leer") ? listarTareas(a, { mias: true, abiertas: true, atrasadas, porPagina: 1 }).then((p) => p.total) : 0);
  const [c, o, f, d, abiertas, atrasadas] = await Promise.all([puede(a, "comercial.leer") ? comercial(a) : undefined, puede(a, "proyectos.leer") ? operaciones(a) : undefined, puede(a, "finanzas.leer") ? finanzas(a) : undefined, puede(a, "direccion.leer") ? direccion(a) : undefined, mias(false), mias(true)]);
  return { comercial: c, operaciones: o, finanzas: f, direccion: d, tareas: { abiertas, atrasadas } };
}
/** Lo atrasado de cada área: es el número rojo de su piso. */
export const porAtender = (d: Edificio): Partial<Record<Area, { n: number; t: string }>> => ({
  comercial: d.comercial && { n: d.comercial.atrasados, t: "seguimientos atrasados" }, operaciones: d.operaciones && { n: d.operaciones.atrasados, t: "proyectos con atraso" },
  finanzas: d.finanzas && { n: d.finanzas.vencidas, t: "cuotas vencidas" }, direccion: d.direccion && { n: d.direccion.vencidas + d.direccion.pendientes, t: "tareas vencidas o aprobaciones pendientes" },
});

/** Cuántos registros tiene cada tablero, por su dirección. Solo cuenta los de las áreas que la persona ve. */
export async function conteos(a: Actor): Promise<Record<string, number>> {
  const o = a.organizacionId, l: [string, ReturnType<typeof sql>][] = [];
  if (puede(a, "comercial.leer")) l.push(["/comercial/clientes", sql`from clientes where organizacion_id = ${o}`], ["/comercial/oportunidades", sql`from oportunidades where organizacion_id = ${o}`], ["/comercial/licitaciones", sql`from oportunidades where organizacion_id = ${o} and es_licitacion`]);
  if (puede(a, "proyectos.leer")) l.push(["/operaciones/proyectos", sql`from proyectos p where p.organizacion_id = ${o} and ${proyectosVisibles(a)}`], ["/operaciones/plantillas", sql`from plantillas where organizacion_id = ${o}`]);
  if (puede(a, "finanzas.leer")) l.push(["/finanzas/cuotas", sql`from cuotas where organizacion_id = ${o}`], ["/finanzas/cobros", sql`from cobro_aplicaciones ca join cobros c on c.id = ca.cobro_id where c.organizacion_id = ${o}`], ["/finanzas/rendiciones", sql`from gastos where organizacion_id = ${o} and tipo = 'rendicion'`], ["/finanzas/gastos-fijos", sql`from gastos where organizacion_id = ${o} and tipo = 'fijo'`], ["/finanzas/gastos", sql`from gastos where organizacion_id = ${o}`]);
  if (puede(a, "direccion.leer")) l.push(["/direccion/tareas", sql`from tareas where organizacion_id = ${o} and proyecto_id is null and padre_id is null`], ["/direccion/codigos", sql`from proyectos where organizacion_id = ${o}`], ["/direccion/aprobaciones", sql`from propuestas where organizacion_id = ${o} and estado = 'pendiente'`]);
  if (!l.length) return {};
  return Object.fromEntries((await filas<{ ruta: string; n: number }>(sql.join(l.map(([ruta, de]) => sql`select ${ruta}::text as ruta, count(*)::int as n ${de}`), sql` union all `))).map((x) => [x.ruta, x.n]));
}

/* ---------- Finanzas: cobros y reparto ---------- */
export interface CuotaPorCobrar { id: string; proyectoId: string; codigo: string; proyecto: string; numero: number; pendiente: string; vence: string | null; vencida: boolean; /** Qué parte de lo pactado por el proyecto falta cobrar en esta cuota, y cuánto pesa ese proyecto frente al mayor. */ parte: number; peso: number }
export interface ParteDe { participante: string; participanteId: string; liquidado: string; pendiente: string; debe: boolean; razonLiquidado: number; razonPendiente: number; razonTotal: number }
export interface Cobros {
  monedas: { moneda: Moneda; cobrado: string; porCobrar: string; cobradas: number; pendientes: number; razon: number }[];
  cuotas: CuotaPorCobrar[]; mas: { n: number; monto: string[] } | null;
  reparto: { moneda: Moneda; partes: ParteDe[] }[];
  repartir: { porDistribuir: number; porLiquidar: number; liquidadas: number };
}
/** Lo efectivamente cobrado, lo que falta y lo que corresponde a cada participante. Nada previsto aparece como recibido. */
export async function cobrosYReparto(a: Actor, caben = 8): Promise<Cobros> {
  exigir(a, "finanzas.leer");
  const o = a.organizacionId, dia = hoy(), [tot, cuo, par, [rep]] = await Promise.all([
    filas<{ moneda: Moneda; cobrado: string; pendiente: string; cobradas: number; pendientes: number }>(sql`select moneda, sum(cobrado)::${n2} as cobrado, sum(total_pactado - cobrado)::${n2} as pendiente, count(*) filter (where cobrado >= total_pactado)::int as cobradas, count(*) filter (where cobrado < total_pactado)::int as pendientes
      from cuotas_situacion where organizacion_id = ${o} and anulada_en is null group by moneda`),
    filas<{ id: string; proyecto_id: string; codigo: string; proyecto: string; numero: number; moneda: Moneda; pendiente: string; vence: string | null; contrato: string }>(sql`
      select q.id, p.id as proyecto_id, p.codigo, p.nombre as proyecto, q.numero, q.moneda, (q.total_pactado - q.cobrado)::${n2} as pendiente, q.fecha_prevista::text as vence, x.contrato
      from cuotas_situacion q join proyectos p on p.id = q.proyecto_id join lateral (select sum(total_pactado)::${n2} as contrato from cuotas where proyecto_id = q.proyecto_id and moneda = q.moneda and anulada_en is null) x on true
      where q.organizacion_id = ${o} and q.anulada_en is null and q.cobrado < q.total_pactado order by q.fecha_prevista nulls last, p.codigo, q.numero`),
    filas<{ id: string; nombre: string; moneda: Moneda; corresponde: string; liquidado: string }>(sql`select pt.id, pt.nombre, l.moneda, sum(pa.monto_correspondiente)::${n2} as corresponde, sum(lp.liquidado)::${n2} as liquidado from ${partesDe(a)} join participantes pt on pt.id = pa.participante_id group by pt.id, pt.nombre, l.moneda order by sum(pa.monto_correspondiente) desc, pt.nombre`),
    filas<{ dist: number; liq: number; listas: number }>(sql`select (select count(*)::int from ${porDistribuir(a)}) as dist, count(*) filter (where debe)::int as liq, count(*) filter (where not debe)::int as listas from (select l.id, sum(pa.monto_correspondiente - lp.liquidado) > 0 as debe from ${partesDe(a)} group by l.id) z`),
  ]);
  const contrato = (m: Moneda) => cuo.filter((x) => x.moneda === m).map((x) => aUnidades(x.contrato)).reduce((s, x) => (x > s ? x : s), 0n), mayor = new Map(tot.map((x) => [x.moneda, contrato(x.moneda)])), resto = cuo.slice(caben);
  return {
    monedas: porMoneda(tot, (x) => x.cobradas + x.pendientes).map(({ moneda, suyas: [x] }) => ({ moneda, cobrado: formatear(x!.cobrado, moneda), porCobrar: formatear(x!.pendiente, moneda), cobradas: x!.cobradas, pendientes: x!.pendientes, razon: razon(aUnidades(x!.cobrado), aUnidades(x!.cobrado) + aUnidades(x!.pendiente)) })),
    cuotas: cuo.slice(0, caben).map((x) => ({ id: x.id, proyectoId: x.proyecto_id, codigo: x.codigo, proyecto: x.proyecto, numero: x.numero, pendiente: formatear(x.pendiente, x.moneda), vence: x.vence, vencida: !!x.vence && x.vence < dia, parte: razon(aUnidades(x.pendiente), aUnidades(x.contrato)), peso: razon(aUnidades(x.contrato), mayor.get(x.moneda)!) })),
    mas: resto.length ? { n: resto.length, monto: abreviarTotales(resto.map((x) => ({ moneda: x.moneda, monto: x.pendiente }))) } : null,
    reparto: porMoneda(par, () => 1).map(({ moneda, suyas }) => { const total = suma(suyas.map((x) => aUnidades(x.corresponde))), tope = suyas.map((x) => aUnidades(x.corresponde)).reduce((s, x) => (x > s ? x : s), 0n);
      return { moneda, partes: suyas.map((x) => { const [c, l] = [aUnidades(x.corresponde), aUnidades(x.liquidado)]; return { participante: x.nombre, participanteId: x.id, liquidado: formatear(x.liquidado, moneda), pendiente: formatear(aTexto(c - l), moneda), debe: c > l, razonLiquidado: razon(l, tope), razonPendiente: razon(c - l, tope), razonTotal: razon(c, total) }; }) }; }),
    repartir: { porDistribuir: rep!.dist, porLiquidar: rep!.liq, liquidadas: rep!.listas },
  };
}

/* ---------- Dirección: de la propuesta al reparto ---------- */
export type Nodo = "propuesta" | "ganado" | "perdido" | "directo" | "cuotas" | "sin_cuota" | "cobrado" | "por_cobrar" | "liquidado" | "por_liquidar" | "sin_repartir";
export interface Flujo { moneda: Moneda; nodos: Partial<Record<Nodo, { texto: string; valor: number }>>; otras: { moneda: Moneda; cobrado: string; porCobrar: string }[] }
/**
 * El recorrido del dinero en una sola unidad: neto, sin impuesto. Lo cobrado se lleva a neto en la misma proporción de su cuota.
 * `valor` va de 0 a 1 frente a la etapa mayor y solo sirve para dibujar.
 */
export async function flujoDelDinero(a: Actor): Promise<Flujo | null> {
  exigir(a, "direccion.leer"); exigir(a, "comercial.leer"); exigir(a, "finanzas.leer");
  const o = a.organizacionId, l = await filas<{ moneda: Moneda; que: string; n: number; monto: string }>(sql`
    select pr.moneda, case x.estado when 'ganada' then 'ganado' when 'perdida' then 'perdido' else 'propuesta' end as que, count(*)::int as n, sum(pr.neto)::${n2} as monto
      from oportunidades x join lateral (select moneda, neto from presupuestos where oportunidad_id = x.id order by (estado = 'aprobado') desc, version desc limit 1) pr on true where x.organizacion_id = ${o} group by 1, 2
    union all select moneda, case when presupuesto_id is null then 'directo' else 'de_presupuesto' end, count(*)::int, sum(neto_pactado)::${n2} from cuotas where organizacion_id = ${o} and anulada_en is null group by 1, 2
    union all select moneda, 'cobrado', count(*)::int, sum(round(cobrado * neto_pactado / nullif(total_pactado, 0), 4))::${n2} from cuotas_situacion where organizacion_id = ${o} and anulada_en is null and cobrado > 0 group by 1
    union all select l.moneda, 'corresponde', count(*)::int, sum(pa.monto_correspondiente)::${n2} from ${partesDe(a)} group by 1
    union all select l.moneda, 'liquidado', count(*)::int, sum(lp.liquidado)::${n2} from ${partesDe(a)} group by 1
    union all select moneda, 'sin_repartir', count(*)::int, sum(neto)::${n2} from (select q.moneda, round(z.monto_cuota * q.neto_pactado / nullif(q.total_pactado, 0), 4) as neto from cobro_aplicaciones z join cuotas q on q.id = z.cuota_id where z.id in (select ca.id from ${porDistribuir(a)})) y group by 1`);
  const [principal, ...demas] = porMoneda(l, (x) => x.n);
  if (!principal) return null;
  const leer = (g: typeof principal) => {
    const u = (q: string) => aUnidades(g.suyas.find((x) => x.que === q)?.monto ?? "0"), max0 = (x: bigint) => (x > 0n ? x : 0n);
    const [ganado, dePresupuesto, directo, cobrado, corresponde, liquidado] = [u("ganado"), u("de_presupuesto"), u("directo"), u("cobrado"), u("corresponde"), u("liquidado")], cuotas = dePresupuesto + directo;
    return { propuesta: u("propuesta"), ganado, perdido: u("perdido"), directo, cuotas, sin_cuota: max0(ganado - dePresupuesto), cobrado, por_cobrar: max0(cuotas - cobrado), liquidado, por_liquidar: max0(corresponde - liquidado), sin_repartir: u("sin_repartir") } satisfies Record<Nodo, bigint>;
  };
  const v = leer(principal), tope = Object.values(v).reduce((s, x) => (x > s ? x : s), 1n), siempre: Nodo[] = ["propuesta", "ganado", "cuotas", "cobrado", "por_cobrar"];
  return { moneda: principal.moneda, nodos: Object.fromEntries((Object.entries(v) as [Nodo, bigint][]).filter(([k, x]) => x > 0n || siempre.includes(k)).map(([k, x]) => [k, { texto: abreviar(aTexto(x), principal.moneda), valor: razon(x, tope) }])),
    otras: demas.map((g) => { const x = leer(g); return { moneda: g.moneda, cobrado: abreviar(aTexto(x.cobrado), g.moneda), porCobrar: abreviar(aTexto(x.por_cobrar), g.moneda) }; }) };
}
export interface Paneles {
  comercial?: { ganadas: number; perdidas: number; abiertas: number };
  operaciones: { enObra: number; terminados: number; fases: { nombre: string; n: number }[] };
}
/** Conteos para los paneles de Dirección. Las fases se agrupan por nombre, porque cada plantilla tiene las suyas. */
export async function paneles(a: Actor): Promise<Paneles> {
  exigir(a, "direccion.leer");
  const o = a.organizacionId, [[c], fases, [p]] = await Promise.all([
    puede(a, "comercial.leer") ? filas<{ ganadas: number; perdidas: number; abiertas: number }>(sql`select count(*) filter (where estado = 'ganada')::int as ganadas, count(*) filter (where estado = 'perdida')::int as perdidas, count(*) filter (where estado not in ('ganada','perdida'))::int as abiertas from oportunidades where organizacion_id = ${o}`) : [undefined],
    filas<{ nombre: string; n: number }>(sql`select coalesce(f.nombre, 'Sin fase') as nombre, count(*)::int as n from proyectos p left join proyecto_fases f on f.id = p.fase_actual_id where p.organizacion_id = ${o} and p.estado = 'en_desarrollo' and ${proyectosVisibles(a)} group by 1 order by min(coalesce(f.orden, 0)), 1 limit 9`),
    filas<{ obra: number; fin: number }>(sql`select count(*) filter (where p.estado = 'en_desarrollo')::int as obra, count(*) filter (where p.estado = 'terminado')::int as fin from proyectos p where p.organizacion_id = ${o} and ${proyectosVisibles(a)}`),
  ]);
  return { comercial: c, operaciones: { enObra: p!.obra, terminados: p!.fin, fases } };
}

/* ---------- Dirección: registro de códigos ---------- */
export interface Serie { tipo: TipoProyecto; siguiente: string; casillas: { codigo: string; estado: "libre" | "siguiente" | "en_desarrollo" | "congelado" | "terminado" | "cancelado"; nombre?: string; proyectoId?: string }[]; antes: number }
/** Los códigos de cada serie, con los saltos sin usar y el próximo que se asignará. Muestra los últimos `caben`. */
export async function registroDeCodigos(a: Actor, caben = 84): Promise<{ series: Serie[]; fuera: { codigo: string; nombre: string; proyectoId: string }[] }> {
  exigir(a, "direccion.leer"); exigir(a, "proyectos.leer_todos");
  const [l, cor] = await Promise.all([
    filas<{ id: string; codigo: string; norma: string; nombre: string; estado: "en_desarrollo" }>(sql`select id, codigo, codigo_normalizado as norma, nombre, estado from proyectos where organizacion_id = ${a.organizacionId} order by codigo`),
    filas<{ serie: string; ultimo: number }>(sql`select serie, ultimo::int from correlativos where organizacion_id = ${a.organizacionId}`),
  ]);
  const por = new Map(l.map((p) => [p.norma, p])), FORMA: Record<TipoProyecto, RegExp> = { proyecto: /^ID-(\d+)$/, ejecucion: /^ID-(\d+)E$/, mantencion: /^ID-(\d+)M$/ };
  const series = TIPOS_PROYECTO.map((tipo): Serie => {
    const nums = l.flatMap((p) => { const m = FORMA[tipo].exec(p.norma); return m ? [Number(m[1])] : []; });
    let sig = (cor.find((c) => c.serie === tipo)?.ultimo ?? 0) + 1;
    while (por.has(normalizarCodigo(formarCodigo(tipo, sig)))) sig++;
    const hasta = Math.max(sig, ...nums), desde = Math.max(Math.min(sig, ...nums), hasta - caben + 1);
    const casillas = Array.from({ length: hasta - desde + 1 }, (_, i) => { const n = desde + i, codigo = formarCodigo(tipo, n), p = por.get(normalizarCodigo(codigo)); return p ? { codigo: p.codigo, estado: p.estado, nombre: p.nombre, proyectoId: p.id } : { codigo, estado: n === sig ? "siguiente" as const : "libre" as const }; });
    return { tipo, siguiente: formarCodigo(tipo, sig), casillas, antes: nums.filter((n) => n < desde).length };
  });
  return { series, fuera: l.filter((p) => !Object.values(FORMA).some((f) => f.test(p.norma))).map((p) => ({ codigo: p.codigo, nombre: p.nombre, proyectoId: p.id })) };
}

/* ---------- Dirección: liquidaciones por proyecto ---------- */
export interface LiquidacionProyecto { proyecto_id: string; codigo: string; proyecto: string; estado: string; moneda: Moneda; pactado: string; cobrado: string; corresponde: string; liquidado: string; partes: { participante_id: string; participante: string; corresponde: string; liquidado: string }[] }
/** Un renglón por proyecto y moneda: lo pactado, lo cobrado y lo repartido, con el detalle de cada participante. Una cuota en UF pagada en pesos se reparte en pesos: ahí hay dos renglones. */
export async function liquidacionesPorProyecto(a: Actor): Promise<LiquidacionProyecto[]> {
  exigir(a, "finanzas.leer");
  const o = a.organizacionId;
  return filas<LiquidacionProyecto>(sql`
    with q as (select proyecto_id, moneda, sum(total_pactado)::${n2} as pactado, sum(cobrado)::${n2} as cobrado from cuotas_situacion where organizacion_id = ${o} and anulada_en is null group by 1, 2),
      r as (select l.proyecto_id, l.moneda, pt.id, pt.nombre, sum(pa.monto_correspondiente)::${n2} as corresponde, sum(lp.liquidado)::${n2} as liquidado from ${partesDe(a)} join participantes pt on pt.id = pa.participante_id group by 1, 2, 3, 4),
      s as (select proyecto_id, moneda, sum(corresponde)::${n2} as corresponde, sum(liquidado)::${n2} as liquidado, json_agg(json_build_object('participante_id', id, 'participante', nombre, 'corresponde', corresponde::text, 'liquidado', liquidado::text) order by corresponde desc, nombre) as partes from r group by 1, 2)
    select p.id as proyecto_id, p.codigo, p.nombre as proyecto, p.estado, coalesce(q.moneda, s.moneda) as moneda, coalesce(q.pactado, 0)::${n2} as pactado, coalesce(q.cobrado, 0)::${n2} as cobrado, coalesce(s.corresponde, 0)::${n2} as corresponde, coalesce(s.liquidado, 0)::${n2} as liquidado, coalesce(s.partes, '[]') as partes
    from q full join s on s.proyecto_id = q.proyecto_id and s.moneda = q.moneda join proyectos p on p.id = coalesce(q.proyecto_id, s.proyecto_id) order by p.codigo desc, 5`);
}

/* ---------- Comercial: ganado y perdido ---------- */
export interface Cierres { ganadas: number; perdidas: number; ganado: string[]; perdido: string[]; /** Parte del dinero cerrado que se ganó, en la moneda con más cierres. */ delDinero: { moneda: Moneda; razon: number } | null; delConteo: number }
/** Lo cerrado en el año. Compara dinero solo dentro de una moneda. */
export async function cierresDelAno(a: Actor): Promise<Cierres> {
  exigir(a, "comercial.leer");
  const l = await filas<{ estado: string; moneda: Moneda | null; n: number; monto: string }>(sql`select x.estado, pr.moneda, count(*)::int as n, coalesce(sum(pr.neto), 0)::${n2} as monto from oportunidades x
    left join lateral (select moneda, neto from presupuestos where oportunidad_id = x.id order by (estado = 'aprobado') desc, version desc limit 1) pr on true
    where x.organizacion_id = ${a.organizacionId} and x.estado in ('ganada','perdida') and (x.cerrada_en at time zone ${ZONA})::date >= ${`${hoy().slice(0, 4)}-01-01`} group by 1, 2`);
  const de = (e: string) => l.filter((x) => x.estado === e), cuenta = (e: string) => de(e).reduce((s, x) => s + x.n, 0), con = l.flatMap((x) => (x.moneda ? [{ ...x, moneda: x.moneda }] : [])), textos = (e: string) => abreviarTotales(con.filter((x) => x.estado === e));
  const [g] = porMoneda(con, (x) => x.n), u = (e: string) => suma((g?.suyas ?? []).filter((x) => x.estado === e).map((x) => aUnidades(x.monto))), [ganadas, perdidas] = [cuenta("ganada"), cuenta("perdida")];
  return { ganadas, perdidas, ganado: textos("ganada"), perdido: textos("perdida"), delDinero: g ? { moneda: g.moneda, razon: razon(u("ganada"), u("ganada") + u("perdida")) } : null, delConteo: ganadas + perdidas ? ganadas / (ganadas + perdidas) : 0 };
}
