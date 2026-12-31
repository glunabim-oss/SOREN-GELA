import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { operacion } from "@/contratos/operacion";
import { bd, enTransaccion } from "@/datos/conexion";
import * as t from "@/datos/esquema";
import { formatear, type Moneda } from "@/dominio/dinero";
import { ErrorNegocio, ErrorNoEncontrado } from "@/dominio/errores";
import { hoy } from "@/dominio/fechas";
import type { Permiso } from "@/dominio/permisos";
import { reprogramarCuota } from "./finanzas";
import { actualizarTarea, cambiarEstadoTarea, crearTarea } from "./operaciones";
import { type Actor, auditar, contiene, eventosVisibles, exigir, exigirProyecto, filas, paginar, proyectosVisibles, puede, usuarioId, validar, zId, zTexto, zTextoOpcional } from "./nucleo";

/* ---------- Indicadores ---------- */
export interface Indicador { clave: string; area: "Comercial" | "Operaciones" | "Finanzas"; nombre: string; valores: string[]; definicion: string; fuente: string; filtros: string; enlace: string; atencion?: boolean }
interface Def { clave: string; area: Indicador["area"]; permiso: Permiso; nombre: string; definicion: string; fuente: string; filtros: string; enlace: string; atencion?: boolean; calcular: (a: Actor) => Promise<{ n: number; valores?: { moneda: Moneda; monto: string }[] }> }
const contar = async (q: ReturnType<typeof sql>) => ({ n: (await filas<{ n: number }>(q))[0]!.n });
const sumar = async (q: ReturnType<typeof sql>) => { const valores = await filas<{ moneda: Moneda; monto: string }>(q); return { n: valores.length, valores }; };
const mes = () => `${hoy().slice(0, 7)}-01`;

/** Cada indicador declara qué mide, de dónde sale y qué registros lo explican. Las monedas nunca se suman entre sí. */
const DEFINICIONES: Def[] = [
  { clave: "oportunidades", area: "Comercial", permiso: "comercial.leer", nombre: "Oportunidades abiertas", definicion: "Oportunidades que no están ganadas ni perdidas.", fuente: "Oportunidades", filtros: "Todas las etapas abiertas", enlace: "/comercial/oportunidades?estado=abiertas", calcular: (a) => contar(sql`select count(*)::int as n from oportunidades where organizacion_id = ${a.organizacionId} and estado not in ('ganada','perdida')`) },
  { clave: "en_propuesta", area: "Comercial", permiso: "comercial.leer", nombre: "Neto en propuestas enviadas", definicion: "Suma del neto de los presupuestos en estado Enviado. Es una expectativa, no un ingreso.", fuente: "Presupuestos", filtros: "Estado Enviado", enlace: "/comercial/oportunidades?estado=propuesta_enviada", calcular: (a) => sumar(sql`select moneda, sum(neto)::numeric(18,4) as monto from presupuestos where organizacion_id = ${a.organizacionId} and estado = 'enviado' group by moneda order by moneda`) },
  { clave: "proyectos", area: "Operaciones", permiso: "proyectos.leer_todos", nombre: "Proyectos en desarrollo", definicion: "Proyectos con estado general En desarrollo.", fuente: "Proyectos", filtros: "Estado En desarrollo", enlace: "/operaciones/proyectos?estado=en_desarrollo", calcular: (a) => contar(sql`select count(*)::int as n from proyectos where organizacion_id = ${a.organizacionId} and estado = 'en_desarrollo'`) },
  { clave: "atrasados", area: "Operaciones", permiso: "proyectos.leer_todos", nombre: "Proyectos con tareas atrasadas", definicion: "Proyectos en desarrollo con al menos una tarea principal abierta y vencida.", fuente: "Tareas", filtros: "Vencimiento anterior a hoy", enlace: "/operaciones/proyectos?estado=en_desarrollo&atrasados=1", atencion: true, calcular: (a) => contar(sql`select count(*)::int as n from proyectos p where p.organizacion_id = ${a.organizacionId} and p.estado = 'en_desarrollo' and exists (select 1 from tareas x where x.proyecto_id = p.id and x.padre_id is null and x.estado not in ('completada','cancelada') and x.vence < ${hoy()})`) },
  { clave: "cobrado_mes", area: "Finanzas", permiso: "finanzas.leer", nombre: "Cobrado este mes", definicion: "Suma de cobros reales con fecha del mes en curso, impuesto incluido. Excluye anulados.", fuente: "Cobros", filtros: "Mes calendario actual", enlace: `/finanzas/cobros?periodo=mes`, calcular: (a) => sumar(sql`select moneda, sum(monto)::numeric(18,4) as monto from cobros where organizacion_id = ${a.organizacionId} and anulado_en is null and fecha >= ${mes()} group by moneda order by moneda`) },
  { clave: "por_cobrar", area: "Finanzas", permiso: "finanzas.leer", nombre: "Pendiente por cobrar", definicion: "Total pactado menos cobros aplicados, en cuotas vigentes. Incluye cuotas aún no vencidas.", fuente: "Cuotas y cobros", filtros: "Cuotas no anuladas", enlace: "/finanzas/cuotas?estado=por_cobrar", calcular: (a) => sumar(sql`select moneda, sum(total_pactado - cobrado)::numeric(18,4) as monto from cuotas_situacion where organizacion_id = ${a.organizacionId} and anulada_en is null and cobrado < total_pactado group by moneda order by moneda`) },
  { clave: "vencido", area: "Finanzas", permiso: "finanzas.leer", nombre: "Vencido sin cobrar", definicion: "Parte pendiente de las cuotas cuya fecha prevista ya pasó.", fuente: "Cuotas y cobros", filtros: "Fecha prevista anterior a hoy", enlace: "/finanzas/cuotas?estado=vencida", atencion: true, calcular: (a) => sumar(sql`select moneda, sum(total_pactado - cobrado)::numeric(18,4) as monto from cuotas_situacion where organizacion_id = ${a.organizacionId} and anulada_en is null and cobrado < total_pactado and fecha_prevista < ${hoy()} group by moneda order by moneda`) },
  { clave: "por_liquidar", area: "Finanzas", permiso: "finanzas.leer", nombre: "Pendiente por liquidar", definicion: "Lo que corresponde a participantes por cobros ya distribuidos, menos lo pagado.", fuente: "Liquidaciones", filtros: "Cobros distribuidos", enlace: "/finanzas/liquidaciones?pendientes=1", calcular: (a) => sumar(sql`select l.moneda, (sum(pa.monto_correspondiente) - coalesce(sum(pg.s), 0))::numeric(18,4) as monto from liquidaciones l join liquidacion_partes pa on pa.liquidacion_id = l.id left join lateral (select sum(monto) s from liquidacion_pagos where parte_id = pa.id) pg on true where l.organizacion_id = ${a.organizacionId} group by l.moneda having sum(pa.monto_correspondiente) > coalesce(sum(pg.s), 0) order by l.moneda`) },
];
export async function indicadores(a: Actor, area?: Indicador["area"]): Promise<{ lista: Indicador[]; calculadoEn: Date }> {
  const lista: Indicador[] = [];
  for (const { calcular, permiso, atencion, ...d } of DEFINICIONES) {
    if (!puede(a, permiso) || (area && d.area !== area)) continue;
    const r = await calcular(a);
    lista.push({ ...d, valores: r.valores ? (r.valores.length ? r.valores.map((v) => formatear(v.monto, v.moneda)) : ["Sin montos"]) : [String(r.n)], atencion: atencion && r.n > 0 });
  }
  return { lista, calculadoEn: new Date() };
}

/* ---------- Alertas y actividad ---------- */
export async function listarAlertas(a: Actor, limite = 50) {
  const permisos = [...a.permisos];
  return filas<{ id: string; gravedad: string; mensaje: string; enlace: string; creado_en: string }>(sql`
    select al.id, al.gravedad, al.mensaje, al.enlace, al.creado_en from alertas al left join proyectos p on p.id = al.proyecto_id
    where al.organizacion_id = ${a.organizacionId} and al.resuelta_en is null and al.permiso in (${sql.join(permisos.map((p) => sql`${p}`), sql`, `)}) and (p.id is null or ${proyectosVisibles(a)})
    order by (al.gravedad = 'alta') desc, al.creado_en desc limit ${limite}`);
}
export interface FilaActividad { id: string; actor_tipo: string; actor_nombre: string; accion: string; entidad: string; resumen: string; cambios: Record<string, unknown> | null; creado_en: string; codigo: string | null; proyecto_id: string | null }
export async function listarActividad(a: Actor, f: { proyectoId?: string; actorTipo?: string; entidad?: string; q?: string; pagina?: number; porPagina?: number } = {}) {
  if (f.proyectoId) await exigirProyecto(a, f.proyectoId); else exigir(a, "direccion.leer");
  const v = eventosVisibles(a);
  return paginar<FilaActividad>(sql`
    select x.id::text, x.actor_tipo, x.actor_nombre, x.accion, x.entidad, ${v.resumen} as resumen, ${v.cambios} as cambios, x.creado_en, p.codigo, x.proyecto_id, count(*) over() as total_filas from auditoria x left join proyectos p on p.id = x.proyecto_id
    where x.organizacion_id = ${a.organizacionId} and ${f.proyectoId ? sql`x.proyecto_id = ${f.proyectoId}` : sql`true`} and ${f.actorTipo ? sql`x.actor_tipo = ${f.actorTipo}` : sql`true`} and ${f.entidad ? sql`x.entidad = ${f.entidad}` : sql`true`}
      and ${v.donde} and ${contiene(sql`${v.resumen} || ' ' || x.actor_nombre`, f.q)} order by x.id desc`, f.pagina, f.porPagina);
}

/* ---------- Propuestas (aprobaciones) ---------- */
type Datos = Record<string, unknown>;
interface TipoPropuesta { nombre: string; permiso: Permiso; proyecto: (a: Actor, d: Datos) => Promise<string | null>; esquema: z.ZodType; ejecutar: (a: Actor, d: Datos) => Promise<unknown> }
const proyectoDe = (tabla: "tareas" | "cuotas") => async (a: Actor, d: Datos) => {
  const [x] = await filas<{ proyecto_id: string | null }>(sql`select proyecto_id from ${sql.raw(tabla)} where id = ${String(d[tabla === "tareas" ? "tareaId" : "cuotaId"])} and organizacion_id = ${a.organizacionId}`);
  if (!x) throw new ErrorNoEncontrado("El registro de la propuesta");
  return x.proyecto_id;
};
/** Lo único que LIV u otro actor puede proponer. Al aprobar se ejecuta el mismo caso de uso que usa la interfaz. */
export const TIPOS_PROPUESTA: Record<string, TipoPropuesta> = {
  "tarea.crear": { nombre: "Crear una tarea", permiso: "tareas.editar", proyecto: async (_a, d) => String(d.proyectoId), esquema: z.looseObject({ proyectoId: zId, titulo: zTexto(300) }), ejecutar: crearTarea },
  "tarea.estado": { nombre: "Cambiar el estado de una tarea", permiso: "tareas.editar", proyecto: proyectoDe("tareas"), esquema: z.strictObject({ tareaId: zId, estado: zTexto(30) }), ejecutar: (a, d) => cambiarEstadoTarea(a, String(d.tareaId), String(d.estado)) },
  "tarea.actualizar": { nombre: "Modificar una tarea", permiso: "tareas.editar", proyecto: proyectoDe("tareas"), esquema: z.looseObject({ tareaId: zId, titulo: zTexto(300) }), ejecutar: (a, { tareaId, ...d }) => actualizarTarea(a, String(tareaId), d) },
  "cuota.reprogramar": { nombre: "Reprogramar una cuota", permiso: "finanzas.editar", proyecto: proyectoDe("cuotas"), esquema: z.strictObject({ cuotaId: zId, fechaPrevista: z.iso.date(), motivo: zTexto(300) }), ejecutar: (a, { cuotaId, ...d }) => reprogramarCuota(a, String(cuotaId), d) },
};
/** Una propuesta se ve con el permiso del área a la que afecta. */
const visibilidadPropuesta = (tipo: string, proyectoId: string | null): Permiso => (TIPOS_PROPUESTA[tipo]!.permiso.startsWith("finanzas.") ? "finanzas.leer" : proyectoId ? "proyectos.leer" : "direccion.leer");
export const crearPropuesta = operacion("direccion.crearPropuesta", async (a: Actor, entrada: unknown) => {
  exigir(a, "propuestas.crear");
  const d = validar(z.object({ tipo: z.enum(Object.keys(TIPOS_PROPUESTA) as [string, ...string[]], "Tipo de propuesta no admitido."), datos: z.record(z.string(), z.unknown()), justificacion: zTexto(2000) }), entrada);
  const tipo = TIPOS_PROPUESTA[d.tipo]!;
  const datos = validar(tipo.esquema, d.datos) as Datos;
  if (d.tipo.startsWith("cuota.")) exigir(a, "finanzas.leer");
  const proyectoId = await tipo.proyecto(a, datos);
  if (proyectoId) await exigirProyecto(a, proyectoId); else exigir(a, "direccion.leer");
  return enTransaccion(async () => {
    const [p] = await bd().insert(t.propuestas).values({ organizacionId: a.organizacionId, tipo: d.tipo, proyectoId, datos, justificacion: d.justificacion, actorTipo: a.tipo, actorId: a.id, actorNombre: a.nombre }).returning();
    await auditar(a, { accion: "propuesta.crear", entidad: "propuesta", entidadId: p!.id, proyectoId, visibilidad: visibilidadPropuesta(d.tipo, proyectoId), resumen: `Propuso: ${tipo.nombre.toLowerCase()}`, cambios: { justificacion: d.justificacion } });
    return p!;
  });
});
export async function obtenerPropuesta(a: Actor, id: string) {
  const [p] = z.uuid().safeParse(id).success ? await bd().select().from(t.propuestas).where(and(eq(t.propuestas.id, id), eq(t.propuestas.organizacionId, a.organizacionId))) : [];
  if (!p || (!puede(a, "direccion.leer") && p.actorId !== a.id)) throw new ErrorNoEncontrado("La propuesta");
  return p;
}
export async function listarPropuestas(a: Actor, f: { estado?: string; pagina?: number } = {}) {
  exigir(a, "direccion.leer");
  return paginar<{ id: string; tipo: string; datos: Datos; justificacion: string; estado: string; actor_tipo: string; actor_nombre: string; creado_en: string; resuelta_en: string | null; resuelta: string | null; resolucion: string | null; codigo: string | null; proyecto_id: string | null; sujeto: string | null }>(sql`
    select x.id, x.tipo, x.datos, x.justificacion, x.estado, x.actor_tipo, x.actor_nombre, x.creado_en, x.resuelta_en, u.nombre as resuelta, x.resolucion, p.codigo, x.proyecto_id,
      coalesce((select titulo from tareas where id::text = x.datos->>'tareaId'), (select 'Cuota ' || numero from cuotas where id::text = x.datos->>'cuotaId')) as sujeto, count(*) over() as total_filas
    from propuestas x left join proyectos p on p.id = x.proyecto_id left join usuarios u on u.id = x.resuelta_por where x.organizacion_id = ${a.organizacionId} and ${f.estado ? sql`x.estado = ${f.estado}` : sql`true`} order by (x.estado = 'pendiente') desc, x.creado_en desc`, f.pagina);
}
/** Una persona resuelve. Se ejecuta con SUS permisos y en la misma transacción: si falla, la propuesta sigue pendiente. */
export const resolverPropuesta = operacion("direccion.resolverPropuesta", async (a: Actor, id: string, entrada: unknown) => {
  exigir(a, "direccion.aprobar");
  if (a.tipo !== "usuario") throw new ErrorNegocio("Solo una persona puede resolver propuestas.");
  const d = validar(z.object({ aprobar: z.boolean(), resolucion: zTextoOpcional(500) }), entrada);
  await enTransaccion(async () => {
    const [p] = await bd().select().from(t.propuestas).where(and(eq(t.propuestas.id, validar(zId, id)), eq(t.propuestas.organizacionId, a.organizacionId))).for("update");
    if (!p) throw new ErrorNoEncontrado("La propuesta");
    if (p.estado !== "pendiente") throw new ErrorNegocio("La propuesta ya fue resuelta.");
    const tipo = TIPOS_PROPUESTA[p.tipo]!;
    if (d.aprobar) { exigir(a, tipo.permiso); await tipo.ejecutar(a, p.datos); }
    await bd().update(t.propuestas).set({ estado: d.aprobar ? "aprobada" : "rechazada", resueltaPor: usuarioId(a), resueltaEn: new Date(), resolucion: d.resolucion }).where(eq(t.propuestas.id, id));
    await auditar(a, { accion: d.aprobar ? "propuesta.aprobar" : "propuesta.rechazar", entidad: "propuesta", entidadId: id, proyectoId: p.proyectoId, visibilidad: visibilidadPropuesta(p.tipo, p.proyectoId), resumen: `${d.aprobar ? "Aprobó" : "Rechazó"} la propuesta de ${p.actorNombre}: ${tipo.nombre.toLowerCase()}`, cambios: { propuestaPor: { tipo: p.actorTipo, nombre: p.actorNombre }, resolucion: d.resolucion } });
  });
});

/* ---------- Búsqueda ---------- */
export async function buscar(a: Actor, q: string) {
  if (q.trim().length < 2) return [];
  const o = a.organizacionId;
  const partes = [
    ...(puede(a, "comercial.leer") ? [sql`(select 'Cliente' as tipo, c.nombre as titulo, coalesce(c.rut, '') as detalle, '/comercial/clientes?elemento=' || c.id as enlace from clientes c where c.organizacion_id = ${o} and ${contiene(sql`c.nombre || ' ' || coalesce(c.rut,'')`, q)} order by c.nombre limit 10)`,
      sql`(select 'Oportunidad', x.nombre, c.nombre, '/comercial/oportunidades?elemento=' || x.id from oportunidades x join clientes c on c.id = x.cliente_id where x.organizacion_id = ${o} and ${contiene(sql`x.nombre || ' ' || c.nombre`, q)} order by x.creado_en desc limit 10)`] : []),
    sql`(select 'Proyecto' as tipo, p.codigo || ' · ' || p.nombre as titulo, c.nombre as detalle, '/proyectos/' || p.id as enlace from proyectos p join clientes c on c.id = p.cliente_id where p.organizacion_id = ${o} and ${proyectosVisibles(a)} and ${contiene(sql`p.codigo || ' ' || p.nombre || ' ' || c.nombre`, q)} order by p.codigo desc limit 10)`,
    sql`(select 'Tarea', ta.titulo, p.codigo || ' · ' || p.nombre, '/proyectos/' || p.id || '?elemento=' || ta.id from tareas ta join proyectos p on p.id = ta.proyecto_id where ta.organizacion_id = ${o} and ${proyectosVisibles(a)} and ${contiene(sql`ta.titulo`, q)} order by ta.creado_en desc limit 10)`,
  ];
  return filas<{ tipo: string; titulo: string; detalle: string; enlace: string }>(sql.join(partes, sql` union all `));
}
