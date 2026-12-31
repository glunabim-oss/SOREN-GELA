import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { operacion } from "@/contratos/operacion";
import { bd, enTransaccion } from "@/datos/conexion";
import * as t from "@/datos/esquema";
import { ErrorNegocio, ErrorNoEncontrado, ErrorPermiso, ErrorValidacion } from "@/dominio/errores";
import { claves, ENTREGABLE, etiqueta, exigirTransicion, PROYECTO, TAREA } from "@/dominio/estados";
import { hoy } from "@/dominio/fechas";
import { type Actor, auditar, contiene, diferencias, exigir, exigirProyecto, exigirUsuarioDeOrg, filas, paginar, proyectosVisibles, puede, usuarioId, validar, validarParcial, zFecha, zFechaOpcional, zId, zIdOpcional, zTexto, zTextoOpcional } from "./nucleo";

/* ---------- Proyectos ---------- */
export interface FilaProyecto {
  id: string; codigo: string; nombre: string; tipo: string; estado: string; prioridad: string; cliente_id: string; cliente: string; fase_id: string | null; fase: string | null; responsable_id: string | null; responsable: string | null;
  inicio: string | null; termino_previsto: string | null; tareas: number; completadas: number; atrasadas: number;
}
/** Avance = tareas principales completadas / no canceladas. Es distinto de la fase y del estado general. */
const AVANCE = sql`(select count(*) filter (where estado <> 'cancelada')::int as tareas, count(*) filter (where estado = 'completada')::int as completadas,
  count(*) filter (where estado not in ('completada','cancelada') and vence < ${sql.raw("(now() at time zone 'America/Santiago')::date")})::int as atrasadas from tareas where proyecto_id = p.id and padre_id is null)`;
/** Lo mínimo para la barra lateral: los proyectos que la persona puede ver, por carpeta. */
export const indiceProyectos = (a: Actor) => filas<{ id: string; codigo: string; nombre: string; estado: string }>(sql`select p.id, p.codigo, p.nombre, p.estado from proyectos p where p.organizacion_id = ${a.organizacionId} and p.estado <> 'cancelado' and ${proyectosVisibles(a)} order by p.codigo desc limit 300`);

export async function listarProyectos(a: Actor, f: { q?: string; estado?: string; tipo?: string; clienteId?: string; responsableId?: string; atrasados?: boolean; orden?: string; pagina?: number; porPagina?: number } = {}) {
  exigir(a, "proyectos.leer");
  const orden = f.orden === "termino" ? sql`p.termino_previsto nulls last` : f.orden === "nombre" ? sql`p.nombre` : f.orden === "prioridad" ? sql`array_position(array['critica','alta','media','baja'], p.prioridad)` : sql`p.codigo desc`;
  return paginar<FilaProyecto>(sql`
    select p.id, p.codigo, p.nombre, p.tipo, p.estado, p.prioridad, c.id as cliente_id, c.nombre as cliente, f.id as fase_id, f.nombre as fase, p.responsable_id, u.nombre as responsable, p.inicio::text, p.termino_previsto::text, av.*, count(*) over() as total_filas
    from proyectos p join clientes c on c.id = p.cliente_id left join proyecto_fases f on f.id = p.fase_actual_id left join usuarios u on u.id = p.responsable_id cross join lateral ${AVANCE} av
    where p.organizacion_id = ${a.organizacionId} and ${proyectosVisibles(a)} and ${f.estado ? sql`p.estado = ${f.estado}` : sql`true`} and ${f.tipo ? sql`p.tipo = ${f.tipo}` : sql`true`}
      and ${f.clienteId ? sql`p.cliente_id = ${f.clienteId}` : sql`true`} and ${f.responsableId ? sql`p.responsable_id = ${f.responsableId}` : sql`true`} and ${f.atrasados ? sql`av.atrasadas > 0` : sql`true`}
      and (${contiene(sql`p.nombre || ' ' || p.codigo`, f.q)} or ${f.q ? contiene(sql`c.nombre`, f.q) : sql`false`})
    order by ${orden}, p.id`, f.pagina, f.porPagina);
}
export interface FaseObra { id: string; nombre: string; total: number; completadas: number }
export interface ProyectoObra { id: string; codigo: string; nombre: string; cliente: string; estado: string; estado_motivo: string | null; responsable_id: string | null; responsable: string | null; termino_previsto: string | null; atrasadas: number; fase_actual_id: string | null; fases: FaseObra[]; atraso: boolean }
/** Proyectos abiertos con sus fases y cuántas tareas principales lleva cada una. Es lo que dibuja la obra de Operaciones. */
export async function proyectosEnObra(a: Actor): Promise<ProyectoObra[]> {
  exigir(a, "proyectos.leer");
  const l = await filas<Omit<ProyectoObra, "atraso">>(sql`
    select p.id, p.codigo, p.nombre, c.nombre as cliente, p.estado, p.estado_motivo, p.responsable_id, u.nombre as responsable, p.termino_previsto::text, av.atrasadas, p.fase_actual_id, coalesce(fa.fases, '[]') as fases
    from proyectos p join clientes c on c.id = p.cliente_id left join usuarios u on u.id = p.responsable_id cross join lateral ${AVANCE} av
      left join lateral (select json_agg(json_build_object('id', f.id, 'nombre', f.nombre, 'total', n.total, 'completadas', n.completadas) order by f.orden) as fases from proyecto_fases f
        cross join lateral (select count(*) filter (where estado <> 'cancelada')::int as total, count(*) filter (where estado = 'completada')::int as completadas from tareas where fase_id = f.id and padre_id is null) n where f.proyecto_id = p.id) fa on true
    where p.organizacion_id = ${a.organizacionId} and p.estado in ('en_desarrollo','congelado') and ${proyectosVisibles(a)} order by (p.estado = 'congelado'), p.codigo desc limit 120`);
  const dia = hoy();
  return l.map((p) => ({ ...p, atraso: p.estado === "en_desarrollo" && (p.atrasadas > 0 || (!!p.termino_previsto && p.termino_previsto < dia)) }));
}
export async function fichaProyecto(a: Actor, id: string) {
  const p = await exigirProyecto(a, id);
  const [x] = await filas<{ cliente: string; fase: string | null; responsable: string | null; oportunidad: string | null; version: number | null; plantilla: string | null; tareas: number; completadas: number; atrasadas: number }>(sql`
    select c.nombre as cliente, f.nombre as fase, u.nombre as responsable, o.nombre as oportunidad, pr.version, pl.nombre || ' v' || pv.version as plantilla, av.*
    from proyectos p join clientes c on c.id = p.cliente_id left join proyecto_fases f on f.id = p.fase_actual_id left join usuarios u on u.id = p.responsable_id
      left join oportunidades o on o.id = p.oportunidad_id left join presupuestos pr on pr.id = p.presupuesto_id left join plantilla_versiones pv on pv.id = p.plantilla_version_id left join plantillas pl on pl.id = pv.plantilla_id
      cross join lateral ${AVANCE} av where p.id = ${p.id}`);
  return { ...p, ...x!, clienteNombre: x!.cliente };
}
const editable = (p: { estado: string }) => { if (p.estado === "terminado" || p.estado === "cancelado") throw new ErrorNegocio(`El proyecto está ${etiqueta(p.estado).toLowerCase()}: reábrelo para modificar su plan.`); };

/**
 * Dentro de la transacción, fija el estado del proyecto hasta confirmar. Cerrar un proyecto exige bloquear la misma fila:
 * o el cierre ve este cambio, o este cambio ve el cierre. Con `exclusivo` para operaciones que además modifican el proyecto.
 */
export async function exigirPlanAbierto(a: Actor, proyectoId: string, exclusivo = false) {
  const p = await exigirProyecto(a, proyectoId);
  const [x] = await filas<{ estado: string }>(sql`select estado from proyectos where id = ${proyectoId} ${exclusivo ? sql`for update` : sql`for share`}`);
  editable(x!);
  return p;
}

const zProyecto = z.object({ nombre: zTexto(200), prioridad: z.enum(["baja", "media", "alta", "critica"]), responsableId: zIdOpcional, alcance: zTextoOpcional(8000), inicio: zFechaOpcional, terminoPrevisto: zFechaOpcional });
export const actualizarProyecto = operacion("operaciones.actualizarProyecto", async (a: Actor, id: string, entrada: unknown, parcial = false) => {
  exigir(a, "proyectos.editar");
  const p = await exigirProyecto(a, id);
  const d = parcial ? validarParcial(zProyecto, entrada) : validar(zProyecto, entrada), final = { ...p, ...d };
  if (final.inicio && final.terminoPrevisto && final.terminoPrevisto < final.inicio) throw new ErrorValidacion({ terminoPrevisto: "El término no puede ser anterior al inicio." });
  await exigirUsuarioDeOrg(a, d.responsableId);
  await enTransaccion(async () => {
    await bd().update(t.proyectos).set(d).where(eq(t.proyectos.id, id));
    if (d.responsableId) await bd().insert(t.proyectoMiembros).values({ proyectoId: id, usuarioId: d.responsableId, funcion: "Responsable" }).onConflictDoNothing();
    await auditar(a, { accion: "proyecto.actualizar", entidad: "proyecto", entidadId: id, proyectoId: id, resumen: `Actualizó ${p.codigo}`, cambios: diferencias(p, d) });
  });
});
export const cambiarEstadoProyecto = operacion("operaciones.cambiarEstadoProyecto", async (a: Actor, id: string, entrada: unknown) => {
  exigir(a, "proyectos.editar");
  const d = validar(z.object({ estado: z.enum(claves(PROYECTO)), motivo: zTextoOpcional(500) }), entrada);
  await exigirProyecto(a, id);
  await enTransaccion(async () => {
    const [p] = await bd().select().from(t.proyectos).where(eq(t.proyectos.id, id)).for("update");
    exigirTransicion("proyecto", p!.estado, d.estado);
    if (!d.motivo && (d.estado !== "terminado")) throw new ErrorValidacion({ motivo: "Explica el motivo del cambio." });
    if (d.estado === "terminado") {
      const [n] = await filas<{ n: number }>(sql`select count(*)::int as n from tareas where proyecto_id = ${id} and estado not in ('completada','cancelada')`);
      if (n!.n > 0) throw new ErrorNegocio(`Quedan ${n!.n} tareas abiertas. Complétalas o cancélalas antes de terminar el proyecto.`, "tareas_abiertas");
    }
    const cierra = d.estado === "terminado" || d.estado === "cancelado";
    await bd().update(t.proyectos).set({ estado: d.estado, estadoMotivo: d.motivo, cerradoEn: cierra ? hoy() : null }).where(eq(t.proyectos.id, id));
    await auditar(a, { accion: "proyecto.estado", entidad: "proyecto", entidadId: id, proyectoId: id, resumen: `Pasó ${p!.codigo} a ${etiqueta(d.estado)}`, cambios: { estado: { antes: p!.estado, despues: d.estado }, motivo: d.motivo } });
  });
});
export const cambiarFase = operacion("operaciones.cambiarFase", async (a: Actor, id: string, faseId: string) => {
  exigir(a, "proyectos.editar");
  await enTransaccion(async () => {
    const p = await exigirPlanAbierto(a, id, true);
    const [f] = await bd().select().from(t.proyectoFases).where(and(eq(t.proyectoFases.id, validar(zId, faseId)), eq(t.proyectoFases.proyectoId, id)));
    if (!f) throw new ErrorNoEncontrado("La fase");
    await bd().update(t.proyectos).set({ faseActualId: f.id }).where(eq(t.proyectos.id, id));
    await auditar(a, { accion: "proyecto.fase", entidad: "proyecto", entidadId: id, proyectoId: id, resumen: `Dejó ${p.codigo} en la fase ${f.nombre}` });
  });
});
export async function equipo(a: Actor, proyectoId: string) {
  await exigirProyecto(a, proyectoId);
  return filas<{ id: string; nombre: string; funcion: string | null }>(sql`select u.id, u.nombre, m.funcion from proyecto_miembros m join usuarios u on u.id = m.usuario_id where m.proyecto_id = ${proyectoId} order by u.nombre`);
}
export const modificarEquipo = operacion("operaciones.modificarEquipo", async (a: Actor, proyectoId: string, entrada: unknown) => {
  exigir(a, "proyectos.editar");
  const p = await exigirProyecto(a, proyectoId);
  const d = validar(z.object({ usuarioId: zId, funcion: zTextoOpcional(80), quitar: z.boolean().default(false) }), entrada);
  await exigirUsuarioDeOrg(a, d.quitar ? null : d.usuarioId, "usuarioId");
  await enTransaccion(async () => {
    if (d.quitar) await bd().delete(t.proyectoMiembros).where(and(eq(t.proyectoMiembros.proyectoId, p.id), eq(t.proyectoMiembros.usuarioId, d.usuarioId)));
    else await bd().insert(t.proyectoMiembros).values({ proyectoId: p.id, usuarioId: d.usuarioId, funcion: d.funcion }).onConflictDoUpdate({ target: [t.proyectoMiembros.proyectoId, t.proyectoMiembros.usuarioId], set: { funcion: d.funcion } });
    await auditar(a, { accion: d.quitar ? "equipo.quitar" : "equipo.agregar", entidad: "proyecto", entidadId: p.id, proyectoId: p.id, resumen: `${d.quitar ? "Quitó a una persona del" : "Agregó a una persona al"} equipo de ${p.codigo}`, cambios: { usuarioId: d.usuarioId } });
  });
});

/* ---------- Tareas ---------- */
export interface FilaTarea { id: string; titulo: string; detalle: string | null; estado: string; prioridad: string; fase_id: string | null; padre_id: string | null; responsable_id: string | null; responsable: string | null; inicio: string | null; vence: string | null; requiere: { id: string; titulo: string; estado: string }[] }
const COLUMNAS_TAREA = sql`ta.id, ta.titulo, ta.detalle, ta.estado, ta.prioridad, ta.fase_id, ta.padre_id, ta.responsable_id, u.nombre as responsable, ta.inicio::text, ta.vence::text,
  coalesce((select json_agg(json_build_object('id', r.id, 'titulo', r.titulo, 'estado', r.estado) order by r.orden) from tarea_dependencias d join tareas r on r.id = d.requiere_id where d.tarea_id = ta.id), '[]') as requiere`;
export async function planDe(a: Actor, proyectoId: string) {
  await exigirProyecto(a, proyectoId);
  const fases = await bd().select().from(t.proyectoFases).where(eq(t.proyectoFases.proyectoId, proyectoId)).orderBy(t.proyectoFases.orden);
  const tareas = await filas<FilaTarea>(sql`select ${COLUMNAS_TAREA} from tareas ta left join usuarios u on u.id = ta.responsable_id where ta.proyecto_id = ${proyectoId} order by ta.orden, ta.creado_en`);
  const hitos = await bd().select().from(t.hitos).where(eq(t.hitos.proyectoId, proyectoId)).orderBy(t.hitos.fecha);
  return { fases, tareas, hitos };
}
export interface FilaTareaGlobal extends FilaTarea { proyecto_id: string | null; codigo: string | null; proyecto: string | null }
export async function listarTareas(a: Actor, f: { generales?: boolean; mias?: boolean; abiertas?: boolean; estado?: string; q?: string; desde?: string; hasta?: string; atrasadas?: boolean; pagina?: number; porPagina?: number } = {}) {
  exigir(a, "proyectos.leer");
  if (f.generales) exigir(a, "direccion.leer");
  // Las tareas generales solo las ve Dirección o la persona a quien se asignaron.
  const visible = sql`(ta.proyecto_id is not null and ${proyectosVisibles(a)}) or (ta.proyecto_id is null and ${puede(a, "direccion.leer") ? sql`true` : sql`ta.responsable_id = ${usuarioId(a)}`})`;
  return paginar<FilaTareaGlobal>(sql`
    select ${COLUMNAS_TAREA}, p.id as proyecto_id, p.codigo, p.nombre as proyecto, count(*) over() as total_filas from tareas ta left join proyectos p on p.id = ta.proyecto_id left join usuarios u on u.id = ta.responsable_id
    where ta.organizacion_id = ${a.organizacionId} and (${visible}) and ${f.generales ? sql`ta.proyecto_id is null` : sql`true`} and ${f.mias ? sql`ta.responsable_id = ${usuarioId(a)}` : sql`true`}
      and ${f.abiertas ? sql`ta.estado not in ('completada','cancelada') and (p.id is null or p.estado = 'en_desarrollo')` : sql`true`} and ${f.estado ? sql`ta.estado = ${f.estado}` : sql`true`}
      and ${f.desde ? sql`ta.vence >= ${f.desde}` : sql`true`} and ${f.hasta ? sql`ta.vence <= ${f.hasta}` : sql`true`} and ${f.atrasadas ? sql`ta.vence < ${hoy()}` : sql`true`} and ${contiene(sql`ta.titulo`, f.q)}
    order by ta.vence nulls last, ta.orden, ta.id`, f.pagina, f.porPagina);
}

const zTarea = z.object({
  proyectoId: zIdOpcional, faseId: zIdOpcional, padreId: zIdOpcional, titulo: zTexto(300), detalle: zTextoOpcional(), prioridad: z.enum(["baja", "media", "alta", "critica"]).default("media"),
  responsableId: zIdOpcional, inicio: zFechaOpcional, vence: zFechaOpcional, requiere: z.array(zId).max(30).default([]),
});
export async function exigirAccesoTarea(a: Actor, proyectoId: string | null, responsableId?: string | null) {
  if (proyectoId) { await exigirPlanAbierto(a, proyectoId); return; }
  if (a.tipo === "servicio" || (!puede(a, "direccion.leer") && (!usuarioId(a) || responsableId !== usuarioId(a)))) throw new ErrorPermiso("Las tareas generales las gestiona Dirección.");
}
async function validarTarea(a: Actor, d: Pick<z.output<typeof zTarea>, "proyectoId" | "faseId" | "padreId" | "responsableId" | "inicio" | "vence">, id?: string) {
  if (d.inicio && d.vence && d.vence < d.inicio) throw new ErrorValidacion({ vence: "El vencimiento no puede ser anterior al inicio." });
  await exigirUsuarioDeOrg(a, d.responsableId);
  if (d.faseId) {
    const [f] = await bd().select().from(t.proyectoFases).where(eq(t.proyectoFases.id, d.faseId));
    if (!f || f.proyectoId !== d.proyectoId) throw new ErrorValidacion({ faseId: "La fase no pertenece a este proyecto." });
  }
  if (d.padreId) {
    const [p] = await bd().select().from(t.tareas).where(and(eq(t.tareas.id, d.padreId), eq(t.tareas.organizacionId, a.organizacionId)));
    if (!p || p.proyectoId !== d.proyectoId || p.id === id) throw new ErrorValidacion({ padreId: "La tarea principal no pertenece a este proyecto." });
    if (p.padreId) throw new ErrorValidacion({ padreId: "Una subtarea no puede tener subtareas." });
  }
}
async function guardarDependencias(tareaId: string, proyectoId: string | null, requiere: string[]) {
  await bd().delete(t.tareaDependencias).where(eq(t.tareaDependencias.tareaId, tareaId));
  if (!requiere.length) return;
  const ids = sql.join(requiere.map((r) => sql`${r}::uuid`), sql`, `);
  const [ok] = await filas<{ n: number }>(sql`select count(*)::int as n from tareas where id in (${ids}) and proyecto_id is not distinct from ${proyectoId}::uuid`);
  if (ok!.n !== new Set(requiere).size) throw new ErrorValidacion({ requiere: "Las dependencias deben ser tareas del mismo proyecto." });
  const ciclo = await filas(sql`with recursive previas(id) as (select requiere_id from tarea_dependencias where tarea_id in (${ids}) union select d.requiere_id from tarea_dependencias d join previas p on d.tarea_id = p.id) select 1 from previas where id = ${tareaId}`);
  if (ciclo.length || requiere.includes(tareaId)) throw new ErrorValidacion({ requiere: "Esa dependencia formaría un ciclo." });
  await bd().insert(t.tareaDependencias).values([...new Set(requiere)].map((requiereId) => ({ tareaId, requiereId })));
}
export const crearTarea = operacion("operaciones.crearTarea", async (a: Actor, entrada: unknown) => {
  exigir(a, "tareas.editar");
  const { requiere, ...d } = validar(zTarea, entrada);
  return enTransaccion(async () => {
    await exigirAccesoTarea(a, d.proyectoId, d.responsableId);
    await validarTarea(a, d);
    const [o] = await filas<{ n: number }>(sql`select coalesce(max(orden), 0)::int + 1 as n from tareas where proyecto_id is not distinct from ${d.proyectoId}::uuid`);
    const [x] = await bd().insert(t.tareas).values({ ...d, organizacionId: a.organizacionId, orden: o!.n }).returning();
    await guardarDependencias(x!.id, d.proyectoId, requiere);
    await auditar(a, { accion: "tarea.crear", entidad: "tarea", entidadId: x!.id, proyectoId: d.proyectoId, resumen: `Creó la tarea "${d.titulo}"` });
    return x!;
  });
});
/** Para modificarla: debe llamarse dentro de la transacción, porque deja bloqueado el estado del proyecto. */
async function obtenerTarea(a: Actor, id: string) {
  const [x] = z.uuid().safeParse(id).success ? await bd().select().from(t.tareas).where(and(eq(t.tareas.id, id), eq(t.tareas.organizacionId, a.organizacionId))) : [];
  if (!x) throw new ErrorNoEncontrado("La tarea");
  await exigirAccesoTarea(a, x.proyectoId, x.responsableId);
  return x;
}
export const actualizarTarea = operacion("operaciones.actualizarTarea", async (a: Actor, id: string, entrada: unknown, parcial = false) => {
  exigir(a, "tareas.editar");
  await enTransaccion(async () => {
    const antes = await obtenerTarea(a, id);
    // El proyecto y la tarea principal no cambian al editar.
    const fijos = { proyectoId: antes.proyectoId, padreId: antes.padreId }, datos = { ...(entrada as object), ...fijos };
    const { requiere, ...d } = parcial ? validarParcial(zTarea, datos) : validar(zTarea, datos);
    await validarTarea(a, { ...antes, ...d }, id);
    await bd().update(t.tareas).set(d).where(eq(t.tareas.id, id));
    if (requiere) await guardarDependencias(id, antes.proyectoId, requiere);
    await auditar(a, { accion: "tarea.actualizar", entidad: "tarea", entidadId: id, proyectoId: antes.proyectoId, resumen: `Actualizó la tarea "${d.titulo ?? antes.titulo}"`, cambios: diferencias(antes, d) });
  });
});
export const cambiarEstadoTarea = operacion("operaciones.cambiarEstadoTarea", async (a: Actor, id: string, estado: string) => {
  exigir(a, "tareas.editar");
  const e = validar(z.enum(claves(TAREA)), estado);
  await enTransaccion(async () => {
    await obtenerTarea(a, id);
    const [x] = await bd().select().from(t.tareas).where(eq(t.tareas.id, id)).for("update");
    exigirTransicion("tarea", x!.estado, e);
    if (e === "en_curso" || e === "en_revision" || e === "completada") {
      const previas = await filas<{ titulo: string }>(sql`select r.titulo from tarea_dependencias d join tareas r on r.id = d.requiere_id where d.tarea_id = ${id} and r.estado not in ('completada','cancelada')`);
      if (previas.length) throw new ErrorNegocio(`Primero debe completarse: ${previas.map((p) => `"${p.titulo}"`).join(", ")}.`, "dependencia_pendiente");
    }
    if (e === "completada") {
      const [s] = await filas<{ n: number }>(sql`select count(*)::int as n from tareas where padre_id = ${id} and estado not in ('completada','cancelada')`);
      if (s!.n) throw new ErrorNegocio(`Quedan ${s!.n} subtareas abiertas.`, "subtareas_abiertas");
    }
    await bd().update(t.tareas).set({ estado: e, completadaEn: e === "completada" ? new Date() : null }).where(eq(t.tareas.id, id));
    await auditar(a, { accion: "tarea.estado", entidad: "tarea", entidadId: id, proyectoId: x!.proyectoId, resumen: `Pasó "${x!.titulo}" a ${etiqueta(e)}`, cambios: { estado: { antes: x!.estado, despues: e } } });
  });
});

/** Lectura para el panel de una tarea: basta con poder ver su proyecto, aunque esté cerrado. */
export async function leerTarea(a: Actor, id: string) {
  exigir(a, "proyectos.leer");
  const [x] = z.uuid().safeParse(id).success ? await bd().select().from(t.tareas).where(and(eq(t.tareas.id, id), eq(t.tareas.organizacionId, a.organizacionId))) : [];
  if (!x) throw new ErrorNoEncontrado("La tarea");
  if (x.proyectoId) await exigirProyecto(a, x.proyectoId);
  else if (!puede(a, "direccion.leer") && (!usuarioId(a) || x.responsableId !== usuarioId(a))) throw new ErrorNoEncontrado("La tarea");
  return x;
}
/** Fases de los proyectos visibles, para elegir la fase actual desde el Master. */
export async function fasesPorProyecto(a: Actor) {
  exigir(a, "proyectos.leer");
  return filas<{ id: string; nombre: string; orden: number; proyecto_id: string }>(sql`select f.id, f.nombre, f.orden, f.proyecto_id from proyecto_fases f join proyectos p on p.id = f.proyecto_id where p.organizacion_id = ${a.organizacionId} and ${proyectosVisibles(a)} order by f.proyecto_id, f.orden`);
}
export const crearFase = operacion("operaciones.crearFase", async (a: Actor, proyectoId: string, entrada: unknown) => {
  exigir(a, "proyectos.editar");
  const d = validar(z.object({ nombre: zTexto(120) }), entrada);
  await enTransaccion(async () => {
    const p = await exigirPlanAbierto(a, proyectoId, true);
    const [n] = await filas<{ n: number }>(sql`select coalesce(max(orden), 0)::int + 1 as n from proyecto_fases where proyecto_id = ${proyectoId}`);
    const [f] = await bd().insert(t.proyectoFases).values({ proyectoId, orden: n!.n, nombre: d.nombre }).returning();
    await auditar(a, { accion: "fase.crear", entidad: "proyecto", entidadId: proyectoId, proyectoId, resumen: `Agregó la fase ${d.nombre} a ${p.codigo}`, cambios: { faseId: f!.id } });
  });
});

/* ---------- Hitos y entregables ---------- */
export const crearHito = operacion("operaciones.crearHito", async (a: Actor, proyectoId: string, entrada: unknown) => {
  exigir(a, "proyectos.editar");
  const d = validar(z.object({ nombre: zTexto(200), fecha: zFecha }), entrada);
  await enTransaccion(async () => {
    await exigirPlanAbierto(a, proyectoId);
    const [h] = await bd().insert(t.hitos).values({ ...d, proyectoId }).returning();
    await auditar(a, { accion: "hito.crear", entidad: "hito", entidadId: h!.id, proyectoId, resumen: `Agregó el hito "${d.nombre}"` });
  });
});
export const alternarHito = operacion("operaciones.alternarHito", async (a: Actor, id: string) => {
  exigir(a, "proyectos.editar");
  await enTransaccion(async () => {
    const [previo] = await bd().select().from(t.hitos).where(eq(t.hitos.id, validar(zId, id)));
    if (!previo) throw new ErrorNoEncontrado("El hito");
    await exigirPlanAbierto(a, previo.proyectoId);
    const h = (await bd().select().from(t.hitos).where(eq(t.hitos.id, id)).for("update"))[0]!;
    await bd().update(t.hitos).set({ cumplidoEn: h.cumplidoEn ? null : hoy() }).where(eq(t.hitos.id, id));
    await auditar(a, { accion: "hito.estado", entidad: "hito", entidadId: id, proyectoId: h.proyectoId, resumen: `${h.cumplidoEn ? "Reabrió" : "Cumplió"} el hito "${h.nombre}"` });
  });
});
async function obtenerEntregable(a: Actor, id: string) {
  const [e] = z.uuid().safeParse(id).success ? await bd().select().from(t.entregables).where(eq(t.entregables.id, id)) : [];
  if (!e) throw new ErrorNoEncontrado("El entregable");
  return { ...e, proyecto: await exigirProyecto(a, e.proyectoId) };
}
export { obtenerEntregable as leerEntregable };
export const actualizarEntregable = operacion("operaciones.actualizarEntregable", async (a: Actor, id: string, entrada: unknown) => {
  exigir(a, "proyectos.editar");
  const d = validarParcial(z.object({ nombre: zTexto(200), vence: zFechaOpcional }), entrada);
  await enTransaccion(async () => {
    const e = await obtenerEntregable(a, id);
    await exigirPlanAbierto(a, e.proyectoId);
    await bd().update(t.entregables).set(d).where(eq(t.entregables.id, id));
    await auditar(a, { accion: "entregable.actualizar", entidad: "entregable", entidadId: id, proyectoId: e.proyectoId, resumen: `Actualizó el entregable "${d.nombre ?? e.nombre}"`, cambios: diferencias(e, d) });
  });
});
export async function entregablesDe(a: Actor, proyectoId: string) {
  await exigirProyecto(a, proyectoId);
  return filas<{ id: string; nombre: string; estado: string; vence: string | null; documento_id: string | null; documento: string | null; revisiones: { numero: number; resultado: string; observaciones: string | null; autor: string | null; fecha: string }[] }>(sql`
    select e.id, e.nombre, e.estado, e.vence::text, e.documento_id, d.titulo as documento,
      coalesce((select json_agg(json_build_object('numero', r.numero, 'resultado', r.resultado, 'observaciones', r.observaciones, 'autor', u.nombre, 'fecha', r.creado_en) order by r.numero desc) from entregable_revisiones r left join usuarios u on u.id = r.autor_id where r.entregable_id = e.id), '[]') as revisiones
    from entregables e left join documentos d on d.id = e.documento_id where e.proyecto_id = ${proyectoId} order by e.vence nulls last, e.creado_en, e.nombre`);
}
export const crearEntregable = operacion("operaciones.crearEntregable", async (a: Actor, proyectoId: string, entrada: unknown) => {
  exigir(a, "proyectos.editar");
  const d = validar(z.object({ nombre: zTexto(200), vence: zFechaOpcional }), entrada);
  await enTransaccion(async () => {
    await exigirPlanAbierto(a, proyectoId);
    const [e] = await bd().insert(t.entregables).values({ ...d, proyectoId }).returning();
    await auditar(a, { accion: "entregable.crear", entidad: "entregable", entidadId: e!.id, proyectoId, resumen: `Agregó el entregable "${d.nombre}"` });
  });
});
/** Cada cambio de estado de un entregable queda como una revisión numerada. */
export const revisarEntregable = operacion("operaciones.revisarEntregable", async (a: Actor, id: string, entrada: unknown) => {
  exigir(a, "proyectos.editar");
  const d = validar(z.object({ estado: z.enum(claves(ENTREGABLE)), observaciones: zTextoOpcional(2000), documentoId: zIdOpcional }), entrada);
  await enTransaccion(async () => {
    // Siempre primero el proyecto y después su contenido: el mismo orden en todas las operaciones evita bloqueos cruzados.
    await exigirPlanAbierto(a, (await obtenerEntregable(a, validar(zId, id))).proyectoId);
    const e = (await bd().select().from(t.entregables).where(eq(t.entregables.id, id)).for("update"))[0]!;
    exigirTransicion("entregable", e.estado, d.estado);
    if (d.estado === "observado" && !d.observaciones) throw new ErrorValidacion({ observaciones: "Describe qué debe corregirse." });
    if (d.documentoId) {
      const [doc] = await bd().select().from(t.documentos).where(and(eq(t.documentos.id, d.documentoId), eq(t.documentos.proyectoId, e.proyectoId), eq(t.documentos.ambito, "proyecto")));
      if (!doc) throw new ErrorValidacion({ documentoId: "El documento no pertenece a este proyecto." });
    }
    const [n] = await filas<{ n: number }>(sql`select coalesce(max(numero), 0)::int + 1 as n from entregable_revisiones where entregable_id = ${id}`);
    await bd().insert(t.entregableRevisiones).values({ entregableId: id, numero: n!.n, resultado: d.estado, observaciones: d.observaciones, autorId: usuarioId(a) });
    await bd().update(t.entregables).set({ estado: d.estado, ...(d.documentoId ? { documentoId: d.documentoId } : {}) }).where(eq(t.entregables.id, id));
    await auditar(a, { accion: "entregable.revisar", entidad: "entregable", entidadId: id, proyectoId: e.proyectoId, resumen: `Dejó "${e.nombre}" en ${etiqueta(d.estado)}`, cambios: { estado: { antes: e.estado, despues: d.estado }, observaciones: d.observaciones } });
  });
});

/* ---------- Plantillas ---------- */
const zContenido = z.array(z.object({ nombre: zTexto(120), tareas: z.array(z.object({ titulo: zTexto(300), dias: z.number().int().min(0).max(365).optional(), entregable: z.boolean().optional(), subtareas: z.array(zTexto(300)).optional() })).max(200) })).min(1).max(40);
export type { FasePlantilla } from "@/datos/esquema";
export async function listarPlantillas(a: Actor) {
  exigir(a, "proyectos.leer");
  return filas<{ id: string; nombre: string; descripcion: string | null; version_id: string; version: number; notas: string | null; contenido: t.FasePlantilla[]; proyectos: number }>(sql`
    select p.id, p.nombre, p.descripcion, v.id as version_id, v.version, v.notas, v.contenido, (select count(*)::int from proyectos x where x.plantilla_version_id = v.id) as proyectos
    from plantillas p join plantilla_versiones v on v.plantilla_id = p.id where p.organizacion_id = ${a.organizacionId} and p.archivada_en is null order by p.nombre, v.version desc`);
}
/** Crea la plantilla o, si el nombre ya existe, su versión siguiente. Las versiones anteriores no cambian. */
export const guardarPlantilla = operacion("operaciones.guardarPlantilla", async (a: Actor, entrada: unknown) => {
  exigir(a, "proyectos.editar");
  const d = validar(z.object({ nombre: zTexto(120), descripcion: zTextoOpcional(500), notas: zTextoOpcional(500), contenido: zContenido }), entrada);
  return enTransaccion(async () => {
    const [p] = await bd().insert(t.plantillas).values({ organizacionId: a.organizacionId, nombre: d.nombre, descripcion: d.descripcion }).onConflictDoUpdate({ target: [t.plantillas.organizacionId, t.plantillas.nombre], set: { descripcion: d.descripcion } }).returning();
    const [n] = await filas<{ n: number }>(sql`select coalesce(max(version), 0)::int + 1 as n from plantilla_versiones where plantilla_id = ${p!.id}`);
    const [v] = await bd().insert(t.plantillaVersiones).values({ plantillaId: p!.id, version: n!.n, notas: d.notas, contenido: d.contenido }).returning();
    await auditar(a, { accion: "plantilla.version", entidad: "plantilla", entidadId: p!.id, resumen: `Publicó la versión ${n!.n} de la plantilla ${d.nombre}` });
    return v!;
  });
});

/** Eventos con fecha de los proyectos visibles, para el calendario. */
export async function agenda(a: Actor, desde: string, hasta: string) {
  exigir(a, "proyectos.leer");
  return filas<{ clase: "hito" | "tarea" | "entregable"; id: string; titulo: string; fecha: string; proyecto_id: string; codigo: string; cumplido: boolean }>(sql`
    select * from (
      select 'hito' as clase, h.id, h.nombre as titulo, h.fecha::text, p.id as proyecto_id, p.codigo, h.cumplido_en is not null as cumplido, p.organizacion_id from hitos h join proyectos p on p.id = h.proyecto_id where p.estado = 'en_desarrollo' and ${proyectosVisibles(a)}
      union all select 'entregable', e.id, e.nombre, e.vence::text, p.id, p.codigo, e.estado in ('aprobado','entregado'), p.organizacion_id from entregables e join proyectos p on p.id = e.proyecto_id where e.vence is not null and p.estado = 'en_desarrollo' and ${proyectosVisibles(a)}
      union all select 'tarea', ta.id, ta.titulo, ta.vence::text, p.id, p.codigo, ta.estado in ('completada','cancelada'), p.organizacion_id from tareas ta join proyectos p on p.id = ta.proyecto_id where ta.vence is not null and ta.padre_id is null and p.estado = 'en_desarrollo' and ${proyectosVisibles(a)}
    ) x where organizacion_id = ${a.organizacionId} and fecha between ${desde} and ${hasta} order by fecha, clase, codigo`);
}
