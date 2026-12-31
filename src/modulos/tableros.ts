import { ErrorNegocio, ErrorPermiso } from "@/dominio/errores";
import type { RegistroColumna } from "@/dominio/columnas";
import { escribirValor } from "./columnas";
import * as com from "./comercial";
import { actualizarGasto, cambiarEstadoGasto, reprogramarCuota } from "./finanzas";
import { type Actor, zId } from "./nucleo";
import * as ops from "./operaciones";

/**
 * Qué puede cambiar una celda de tablero y con qué caso de uso. Un tablero es solo una forma de ver y editar:
 * permisos, transiciones, importes y auditoría se resuelven donde siempre. Lo que no figura aquí no se edita por celda.
 */
type Extra = Record<string, string>;
type Editor = (a: Actor, id: string, valor: string | null, extra: Extra) => Promise<unknown>;
const campos = (actualizar: (a: Actor, id: string, entrada: unknown, parcial?: boolean) => Promise<unknown>, nombres: string[]): Record<string, Editor> =>
  Object.fromEntries(nombres.map((n) => [n, (a, id, v) => actualizar(a, id, { [n]: v ?? "" }, true)]));

const EDITORES: Record<string, Record<string, Editor>> = {
  clientes: campos(com.actualizarCliente, ["nombre", "rut", "razonSocial", "giro", "estado"]),
  oportunidades: {
    ...campos(com.actualizarOportunidad, ["nombre", "tipo", "responsableId", "cierreEstimado", "origen"]),
    esLicitacion: (a, id, v) => com.actualizarOportunidad(a, id, { esLicitacion: v === "si" }, true),
    estado: (a, id, estado, x) => com.cambiarEstadoOportunidad(a, id, { estado, motivoPerdida: x.motivoPerdida }),
  },
  proyectos: {
    ...campos(ops.actualizarProyecto, ["nombre", "prioridad", "responsableId", "inicio", "terminoPrevisto"]),
    faseId: (a, id, v) => ops.cambiarFase(a, id, v ?? ""),
    estado: (a, id, estado, x) => ops.cambiarEstadoProyecto(a, id, { estado, motivo: x.motivo }),
  },
  tareas: {
    ...campos(ops.actualizarTarea, ["titulo", "prioridad", "responsableId", "inicio", "vence", "faseId"]),
    estado: (a, id, v) => ops.cambiarEstadoTarea(a, id, v ?? ""),
  },
  entregables: {
    ...campos(ops.actualizarEntregable, ["nombre", "vence"]),
    estado: (a, id, estado, x) => ops.revisarEntregable(a, id, { estado, observaciones: x.observaciones }),
  },
  cuotas: { fechaPrevista: (a, id, fechaPrevista, x) => reprogramarCuota(a, id, { fechaPrevista: x.fechaPrevista || fechaPrevista, motivo: x.motivo }) },
  gastos: {
    ...campos(actualizarGasto, ["concepto", "vence"]),
    estado: (a, id, estado, x) => cambiarEstadoGasto(a, id, { estado, fecha: x.fecha, referencia: x.referencia }),
  },
};
/** Las columnas propias se identifican por su id; las de SOREN, por su nombre. */
const REGISTRO: Record<string, RegistroColumna> = { clientes: "cliente", oportunidades: "oportunidad", proyectos: "proyecto", tareas: "tarea", entregables: "entregable", cuotas: "cuota", gastos: "gasto" };
export async function editarCelda(a: Actor, tablero: string, id: string, columna: string, valor: string | null, extra: Extra = {}) {
  const editores = Object.hasOwn(EDITORES, tablero) ? EDITORES[tablero]! : {};
  if (Object.hasOwn(REGISTRO, tablero) && zId.safeParse(columna).success) return escribirValor(a, REGISTRO[tablero]!, id, columna, valor);
  if (!Object.hasOwn(editores, columna)) throw new ErrorPermiso("Esta columna no se edita desde el tablero.");
  await editores[columna]!(a, id, valor, extra);
}
/** Aplica el mismo cambio a varias filas. Cada una es independiente: las que no cumplen las reglas se informan y no detienen al resto. */
export async function editarVarias(a: Actor, tablero: string, ids: string[], columna: string, valor: string | null, extra: Extra = {}) {
  let hechas = 0;
  const motivos = new Set<string>();
  for (const id of [...new Set(ids)].slice(0, 200)) {
    try { await editarCelda(a, tablero, id, columna, valor, extra); hechas++; }
    catch (e) { if (!(e instanceof ErrorNegocio)) throw e; motivos.add(Object.values(e.campos ?? {})[0] ?? e.message); }
  }
  return { hechas, motivos: [...motivos] };
}

export interface Destino { proyectoId?: string; grupo?: string; padreId?: string; clienteId?: string; licitacion?: boolean }
const CREADORES: Record<string, (a: Actor, nombre: string, d: Destino) => Promise<unknown>> = {
  clientes: (a, nombre, d) => com.crearCliente(a, { nombre, estado: d.grupo }),
  oportunidades: (a, nombre, d) => com.crearOportunidad(a, { nombre, clienteId: d.clienteId ?? "", esLicitacion: !!d.licitacion }),
  tareas: (a, titulo, d) => ops.crearTarea(a, { titulo, proyectoId: d.proyectoId, padreId: d.padreId, faseId: d.proyectoId ? d.grupo : undefined }),
  entregables: (a, nombre, d) => ops.crearEntregable(a, d.proyectoId ?? "", { nombre }),
  fases: (a, nombre, d) => ops.crearFase(a, d.proyectoId ?? "", { nombre }),
};
export async function agregarFila(a: Actor, tablero: string, nombre: string, d: Destino) {
  if (!Object.hasOwn(CREADORES, tablero)) throw new ErrorPermiso("Este tablero no admite filas nuevas.");
  await CREADORES[tablero]!(a, nombre, d);
}
