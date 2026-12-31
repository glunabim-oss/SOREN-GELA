import { sql } from "drizzle-orm";
import { z } from "zod";
import { bd } from "@/datos/conexion";
import * as t from "@/datos/esquema";
import { ErrorNoEncontrado, ErrorPermiso } from "@/dominio/errores";
import { obtenerCliente, obtenerOportunidad } from "./comercial";
import type { FilaActividad } from "./direccion";
import { leerGasto, obtenerCuota } from "./finanzas";
import { type Actor, exigir, exigirProyecto, filas, puede, usuarioId, validar, zTexto } from "./nucleo";
import { leerEntregable, leerTarea } from "./operaciones";

/** Lo que tiene en común el panel de cualquier registro: conversación e historial. Leerlos exige poder ver el registro. */
const REGISTROS = {
  cliente: { columna: "cliente_id", campo: "clienteId", ver: obtenerCliente },
  oportunidad: { columna: "oportunidad_id", campo: "oportunidadId", ver: obtenerOportunidad },
  proyecto: { columna: "proyecto_id", campo: "proyectoId", ver: (a: Actor, id: string) => { exigir(a, "proyectos.leer"); return exigirProyecto(a, id); } },
  tarea: { columna: "tarea_id", campo: "tareaId", ver: leerTarea },
  entregable: { columna: "entregable_id", campo: "entregableId", ver: leerEntregable },
  cuota: { columna: "cuota_id", campo: "cuotaId", ver: obtenerCuota },
  gasto: { columna: "gasto_id", campo: "gastoId", ver: leerGasto },
} as const;
export type Registro = keyof typeof REGISTROS;
const registro = (r: string) => { if (!Object.hasOwn(REGISTROS, r)) throw new ErrorNoEncontrado("El registro"); return REGISTROS[r as Registro]; };

export async function comentar(a: Actor, tipo: string, id: string, texto: unknown) {
  const autorId = usuarioId(a), r = registro(tipo);
  if (!autorId) throw new ErrorPermiso("Solo una persona puede escribir en la conversación.");
  await r.ver(a, id);
  await bd().insert(t.comentarios).values({ organizacionId: a.organizacionId, [r.campo]: id, texto: validar(z.object({ texto: zTexto(4000) }), { texto }).texto, autorId });
}
export async function comentariosDe(a: Actor, tipo: Registro, id: string) {
  const r = registro(tipo);
  await r.ver(a, id);
  return filas<{ id: string; texto: string; autor: string; creado_en: string }>(sql`
    select c.id, c.texto, u.nombre as autor, c.creado_en from comentarios c join usuarios u on u.id = c.autor_id where c.organizacion_id = ${a.organizacionId} and c.${sql.raw(r.columna)} = ${id} order by c.creado_en desc limit 200`);
}
/** Cuántos comentarios tiene cada registro. Solo números: quien llama ya filtró las filas que puede ver. */
export async function contarComentarios(a: Actor, tipo: Registro): Promise<Record<string, number>> {
  const col = sql.raw(REGISTROS[tipo].columna);
  return Object.fromEntries((await filas<{ id: string; n: number }>(sql`select ${col} as id, count(*)::int as n from comentarios where organizacion_id = ${a.organizacionId} and ${col} is not null group by ${col}`)).map((x) => [x.id, x.n]));
}
export async function historialDe(a: Actor, tipo: Registro, id: string) {
  await registro(tipo).ver(a, id);
  // La adjudicación lleva el total del presupuesto: su detalle solo se muestra con permiso comercial.
  const cambios = puede(a, "comercial.leer") ? sql`x.cambios` : sql`case when x.accion = 'proyecto.adjudicar' then null else x.cambios end`;
  return filas<FilaActividad>(sql`select x.id::text, x.actor_tipo, x.actor_nombre, x.accion, x.entidad, x.resumen, ${cambios} as cambios, x.creado_en, null as codigo, x.proyecto_id
    from auditoria x where x.organizacion_id = ${a.organizacionId} and x.entidad = ${tipo} and x.entidad_id = ${id} order by x.id desc limit 100`);
}
