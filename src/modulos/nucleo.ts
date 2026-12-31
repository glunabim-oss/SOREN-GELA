import { and, eq, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { bd } from "@/datos/conexion";
import * as t from "@/datos/esquema";
import { aUnidades, MONEDAS } from "@/dominio/dinero";
import { ErrorNoEncontrado, ErrorPermiso, ErrorValidacion } from "@/dominio/errores";
import { type Entidad, visibilidadDe } from "@/dominio/auditoria";
import type { Permiso } from "@/dominio/permisos";
import { contexto } from "@/observabilidad/contexto";

z.config(z.locales.es());

/** Quién actúa. Todo caso de uso recibe un actor; no existe acceso anónimo a los datos. */
export interface Actor {
  tipo: "usuario" | "servicio" | "sistema";
  /** Id del usuario o de la credencial. */
  id: string | null;
  nombre: string;
  organizacionId: string;
  permisos: ReadonlySet<Permiso>;
}
export const usuarioId = (a: Actor) => (a.tipo === "usuario" ? a.id : null);
export const puede = (a: Actor, p: Permiso) => a.permisos.has(p);
export function exigir(a: Actor, ...permisos: Permiso[]) {
  for (const p of permisos) if (!puede(a, p)) throw new ErrorPermiso();
}

export function validar<S extends z.ZodType>(esquema: S, datos: unknown): z.output<S> {
  const r = esquema.safeParse(datos);
  if (r.success) return r.data;
  const campos: Record<string, string> = {};
  for (const e of r.error.issues) campos[e.path.join(".") || "_"] ??= e.message;
  throw new ErrorValidacion(campos);
}

/** Valida solo los campos presentes: editar una celda no reescribe el resto de la fila con datos quizá antiguos. */
export function validarParcial<S extends z.ZodObject>(esquema: S, datos: unknown): Partial<z.output<S>> {
  const r = validar(esquema.partial(), datos) as Record<string, unknown>;
  return Object.fromEntries(Object.keys((datos ?? {}) as object).filter((k) => k in r).map((k) => [k, r[k]])) as Partial<z.output<S>>;
}

/* Piezas de validación compartidas */
export const zId = z.uuid("Selecciona un valor de la lista.");
export const zTexto = (max = 200) => z.string().trim().min(1, "Este campo es obligatorio.").max(max);
export const zTextoOpcional = (max = 4000) => z.string().trim().max(max).nullish().transform((v) => v || null);
export const zFecha = z.iso.date("Indica una fecha válida.");
export const zFechaOpcional = z.union([zFecha, z.literal(""), z.null()]).optional().transform((v) => v || null);
export const zIdOpcional = z.union([zId, z.literal(""), z.null()]).optional().transform((v) => v || null);
export const zMoneda = z.enum(MONEDAS);
const numeroValido = (v: string) => { try { return aUnidades(v) > 0n; } catch { return false; } };
export const zImporte = z.string("Indica un importe.").trim().refine(numeroValido, "Indica un importe mayor que cero.");
export const zPuntos = z.string("Indica un porcentaje.").trim().refine((v) => numeroValido(v) && aUnidades(v) <= 1_000_000n, "Indica un porcentaje entre 0 y 100.");

interface Evento {
  accion: string; entidad: Entidad; entidadId?: string | null; proyectoId?: string | null; resumen: string; cambios?: Record<string, unknown>;
  /** Permiso para verlo. Obligatorio en documentos y propuestas; en el resto lo define su tipo. */
  visibilidad?: Permiso;
  /** Permiso adicional para ver `cambios`. */
  visibilidadCambios?: Permiso;
}
/** Deja constancia en la auditoría de negocio, dentro de la transacción en curso. */
export async function registrarEvento(quien: { organizacionId: string; tipo: Actor["tipo"] | "cliente"; id: string | null; nombre: string }, e: Evento) {
  const c = contexto();
  if (c) {
    c.hechos.acciones.push(e.accion);
    if (e.entidadId) c.hechos.registros.push(`${e.entidad}:${e.entidadId}`);
    if (e.proyectoId) c.hechos.proyectos.add(e.proyectoId);
  }
  await bd().insert(t.auditoria).values({ ...e, visibilidad: visibilidadDe(e.entidad, e.visibilidad), organizacionId: quien.organizacionId, actorTipo: quien.tipo, actorId: quien.id, actorNombre: quien.nombre, correlacion: c?.correlacion, operacion: c?.operacion });
}
export const auditar = (a: Actor, e: Evento) => registrarEvento(a, e);

/** Lo que un actor puede ver de la auditoría. Un único lugar para la actividad general, la de un proyecto y el historial de un registro. */
export function eventosVisibles(a: Actor) {
  const permisos = sql`(${sql.join([...a.permisos].map((p) => sql`${p}`), sql`, `)})`;
  return {
    donde: a.permisos.size ? sql`x.visibilidad in ${permisos}` : sql`false`,
    cambios: a.permisos.size ? sql`case when x.visibilidad_cambios is null or x.visibilidad_cambios in ${permisos} then x.cambios end` : sql`null`,
    // Las adjudicaciones antiguas mencionaban el número de cuotas en el resumen.
    resumen: puede(a, "finanzas.leer") ? sql`x.resumen` : sql`regexp_replace(x.resumen, ' con [0-9]+ cuotas previstas$', '')`,
  };
}

/** Diferencias entre el registro anterior y los valores nuevos, para la auditoría. */
export function diferencias(antes: Record<string, unknown>, despues: Record<string, unknown>) {
  const cambios: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(despues)) if (v !== undefined && antes[k] !== v) cambios[k] = { antes: antes[k] ?? null, despues: v };
  return cambios;
}

export async function filas<T>(consulta: SQL): Promise<T[]> {
  return (await bd().execute(consulta)).rows as T[];
}

/** Condición SQL que limita los proyectos visibles para el actor. */
export function proyectosVisibles(a: Actor, columnaId: SQL = sql`p.id`): SQL {
  if (puede(a, "proyectos.leer_todos")) return sql`true`;
  if (!puede(a, "proyectos.leer") || a.tipo !== "usuario") return sql`false`;
  return sql`exists (select 1 from proyecto_miembros pm where pm.proyecto_id = ${columnaId} and pm.usuario_id = ${a.id})`;
}

/** Devuelve el proyecto solo si el actor puede verlo. No distingue "no existe" de "no autorizado". */
export async function exigirProyecto(a: Actor, id: string) {
  if (!z.uuid().safeParse(id).success) throw new ErrorNoEncontrado("El proyecto");
  const [p] = await bd().select().from(t.proyectos)
    .where(and(eq(t.proyectos.id, id), eq(t.proyectos.organizacionId, a.organizacionId), proyectosVisibles(a, sql`${t.proyectos.id}`)));
  if (!p) throw new ErrorNoEncontrado("El proyecto");
  return p;
}

/** Comprueba que un usuario pertenezca a la organización antes de asignarle algo. */
export async function exigirUsuarioDeOrg(a: Actor, id: string | null | undefined, campo = "responsableId") {
  if (!id) return;
  const [m] = await bd().select({ id: t.membresias.usuarioId }).from(t.membresias)
    .where(and(eq(t.membresias.organizacionId, a.organizacionId), eq(t.membresias.usuarioId, id), eq(t.membresias.activa, true)));
  if (!m) throw new ErrorValidacion({ [campo]: "Esa persona no está activa en la organización." });
}

export const POR_PAGINA = 25;
export interface Pagina<T> { filas: T[]; total: number; pagina: number; paginas: number }
/** Pagina una consulta que incluya `count(*) over() as total_filas`. */
export async function paginar<T>(consulta: SQL, pagina = 1, porPagina = POR_PAGINA): Promise<Pagina<T>> {
  const p = Math.max(1, Math.trunc(pagina) || 1);
  const r = await filas<T & { total_filas: string }>(sql`${consulta} limit ${porPagina} offset ${(p - 1) * porPagina}`);
  const total = Number(r[0]?.total_filas ?? 0);
  return { filas: r, total, pagina: p, paginas: Math.max(1, Math.ceil(total / porPagina)) };
}
export const contiene = (col: SQL, texto?: string | null) =>
  texto ? sql`unaccent(${col}) ilike unaccent(${`%${texto.replace(/[\\%_]/g, "\\$&")}%`})` : sql`true`;

export const listarPersonas = (a: Actor) =>
  filas<{ id: string; nombre: string }>(sql`select u.id, u.nombre from usuarios u join membresias m on m.usuario_id = u.id where m.organizacion_id = ${a.organizacionId} and m.activa order by u.nombre`);
