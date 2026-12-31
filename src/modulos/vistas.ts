import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { operacion } from "@/contratos/operacion";
import { bd, enTransaccion } from "@/datos/conexion";
import * as t from "@/datos/esquema";
import { mismoNombre } from "@/dominio/columnas";
import { ErrorNegocio, ErrorNoEncontrado, ErrorPermiso } from "@/dominio/errores";
import { type ContenidoVista, FORMAS, type IdTablero, LISTA_TABLEROS, MAX_VISTAS, TABLEROS } from "@/dominio/vistas";
import { type Actor, auditar, exigir, filas, puede, validar, zId, zTexto } from "./nucleo";

/** Compartir cambia lo que ve todo el equipo: exige lo mismo que agregar una columna a ese tablero. */
export const puedeCompartir = (a: Actor, tablero: IdTablero) => puede(a, "tableros.columnas") && puede(a, TABLEROS[tablero].editar);
function exigirCompartir(a: Actor, tablero: IdTablero) { exigir(a, "tableros.columnas", TABLEROS[tablero].editar); }
/** Una vista es de una persona o del equipo; una credencial de servicio no tiene pantalla. */
const autor = (a: Actor) => { if (a.tipo !== "usuario" || !a.id) throw new ErrorPermiso(); return a.id; };
function acceso(a: Actor, tablero: string): IdTablero {
  const id = LISTA_TABLEROS.find((x) => x === tablero);
  if (!id) throw new ErrorNoEncontrado("El tablero");
  exigir(a, TABLEROS[id].leer);
  return id;
}

const zColumna = z.string().min(1).max(60);
const zContenido = z.object({
  forma: z.enum(FORMAS), busqueda: z.string().trim().max(200, "La búsqueda es demasiado larga."),
  filtros: z.record(zColumna, z.array(z.string().max(300)).max(200)).refine((f) => Object.keys(f).length <= 60),
  orden: z.object({ col: zColumna, desc: z.boolean() }).nullable(), agrupar: zColumna.nullable(), ocultas: z.array(zColumna).max(80),
}).transform((c): ContenidoVista => ({ ...c, filtros: Object.fromEntries(Object.entries(c.filtros).filter(([, v]) => v.length)) }));
const zDatos = z.object({ nombre: zTexto(60), equipo: z.boolean().default(false) });

type Fila = typeof t.vistas.$inferSelect;
/** Hasta confirmar, nadie más cambia las vistas de ese tablero. */
async function bloquear(a: Actor, tablero: IdTablero) {
  await bd().execute(sql`select pg_advisory_xact_lock(hashtextextended(${`vistas:${a.organizacionId}:${tablero}`}, 0))`);
  return bd().select().from(t.vistas).where(and(eq(t.vistas.organizacionId, a.organizacionId), eq(t.vistas.tablero, tablero)));
}
/** Los nombres no se repiten entre las del equipo, ni entre las de una misma persona. */
function exigirLugar(todas: Fila[], d: { nombre: string; equipo: boolean }, autorId: string, salvo?: string) {
  const l = todas.filter((v) => v.id !== salvo && v.equipo === d.equipo && (d.equipo || v.autorId === autorId));
  if (l.some((v) => mismoNombre(v.nombre, d.nombre))) throw new ErrorNegocio("Ya existe una vista con ese nombre.", "conflicto", { nombre: "Ya existe una vista con ese nombre." });
  if (l.length >= MAX_VISTAS) throw new ErrorNegocio(`Ya hay ${MAX_VISTAS} vistas ${d.equipo ? "del equipo" : "tuyas"} en este tablero. Elimina una para agregar otra.`);
}
/** La vista, si esta persona puede cambiarla. La de otra persona no existe para nadie más. */
async function administrada(a: Actor, id: string) {
  const yo = autor(a), leer = async () => (zId.safeParse(id).success ? await bd().select().from(t.vistas).where(and(eq(t.vistas.id, id), eq(t.vistas.organizacionId, a.organizacionId))) : [])[0];
  const v = await leer();
  if (!v || !puede(a, TABLEROS[v.tablero].leer) || (!v.equipo && v.autorId !== yo)) throw new ErrorNoEncontrado("La vista");
  const todas = await bloquear(a, v.tablero), vista = todas.find((x) => x.id === id);
  if (!vista) throw new ErrorNoEncontrado("La vista");
  if (vista.equipo) exigirCompartir(a, vista.tablero);
  return { vista, todas, yo };
}
/** Las personales no se auditan: solo cambian la pantalla de su autor. */
const constancia = (a: Actor, v: Pick<Fila, "id" | "tablero">, accion: string, resumen: string) => auditar(a, { accion, entidad: "vista", entidadId: v.id, visibilidad: TABLEROS[v.tablero].leer, resumen: `${resumen} en ${TABLEROS[v.tablero].nombre}` });

export const crearVista = operacion("vistas.crear", async (a: Actor, tablero: string, entrada: unknown, contenido: unknown): Promise<{ id: string }> => {
  const autorId = autor(a), id = acceso(a, tablero), d = validar(zDatos, entrada), c = validar(zContenido, contenido);
  if (d.equipo) exigirCompartir(a, id);
  return enTransaccion(async () => {
    exigirLugar(await bloquear(a, id), d, autorId);
    const [v] = await bd().insert(t.vistas).values({ ...d, contenido: c, tablero: id, autorId, organizacionId: a.organizacionId }).returning();
    if (d.equipo) await constancia(a, v!, "vista.compartir", `Compartió la vista «${d.nombre}»`);
    return { id: v!.id };
  });
});
export const actualizarVista = operacion("vistas.actualizar", async (a: Actor, id: string, entrada: unknown) => {
  const d = validar(zDatos, entrada);
  await enTransaccion(async () => {
    const { vista: v, todas, yo } = await administrada(a, id), datos = { nombre: d.nombre, equipo: v.equipo || d.equipo };
    if (datos.equipo) exigirCompartir(a, v.tablero);
    if (datos.nombre === v.nombre && datos.equipo === v.equipo) return;
    exigirLugar(todas, datos, yo, id);
    await bd().update(t.vistas).set(datos).where(eq(t.vistas.id, id));
    if (!v.equipo && datos.equipo) await constancia(a, v, "vista.compartir", `Compartió la vista «${d.nombre}»`);
    else if (v.equipo) await constancia(a, v, "vista.actualizar", `Cambió el nombre de la vista «${v.nombre}» a «${d.nombre}»`);
  });
});
export const guardarVista = operacion("vistas.guardar", async (a: Actor, id: string, version: number, contenido: unknown) => {
  const c = validar(zContenido, contenido);
  await enTransaccion(async () => {
    const { vista: v } = await administrada(a, id);
    if (v.version !== version) throw new ErrorNegocio(`Otra persona cambió la vista «${v.nombre}» mientras la mirabas. Recarga para ver sus cambios, o guarda los tuyos como una vista nueva.`, "conflicto");
    await bd().update(t.vistas).set({ contenido: c, version: v.version + 1 }).where(eq(t.vistas.id, id));
    if (v.equipo) await constancia(a, v, "vista.actualizar", `Cambió lo que muestra la vista «${v.nombre}»`);
  });
});
export const eliminarVista = operacion("vistas.eliminar", async (a: Actor, id: string) => {
  await enTransaccion(async () => {
    const { vista: v } = await administrada(a, id);
    await bd().delete(t.vistas).where(eq(t.vistas.id, id));
    if (v.equipo) await constancia(a, v, "vista.eliminar", `Eliminó la vista «${v.nombre}»`);
  });
});

export interface Vista { id: string; nombre: string; equipo: boolean; propia: boolean; autor: string; version: number; contenido: ContenidoVista }
/** Las del equipo y las de quien pregunta. */
export async function vistasDe(a: Actor, tablero: IdTablero): Promise<Vista[]> {
  exigir(a, TABLEROS[tablero].leer);
  return filas<Vista>(sql`select v.id, v.nombre, v.equipo, v.autor_id = ${a.id}::uuid as propia, u.nombre as autor, v.version, v.contenido from vistas v join usuarios u on u.id = v.autor_id
    where v.organizacion_id = ${a.organizacionId} and v.tablero = ${tablero} and (v.equipo or v.autor_id = ${a.id}::uuid) order by v.equipo desc, lower(v.nombre)`);
}
