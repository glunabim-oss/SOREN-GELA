/** Estados válidos y transiciones permitidas de cada entidad. */
import { ErrorNegocio } from "./errores";

type Mapa = Record<string, readonly string[]>;

export const OPORTUNIDAD = {
  nueva: ["en_estudio", "perdida"],
  en_estudio: ["propuesta_enviada", "perdida"],
  propuesta_enviada: ["en_estudio", "pre_cierre", "perdida"],
  pre_cierre: ["propuesta_enviada", "perdida"], // "ganada" solo se alcanza mediante la adjudicación
  ganada: [],
  perdida: ["en_estudio"],
} as const satisfies Mapa;

export const PRESUPUESTO = {
  borrador: ["enviado"],
  enviado: ["aprobado", "rechazado", "reemplazado"],
  aprobado: [],
  rechazado: [],
  reemplazado: [],
} as const satisfies Mapa;

export const PROYECTO = {
  en_desarrollo: ["congelado", "terminado", "cancelado"],
  congelado: ["en_desarrollo", "cancelado"],
  terminado: ["en_desarrollo"],
  cancelado: [],
} as const satisfies Mapa;

export const TAREA = {
  pendiente: ["en_curso", "bloqueada", "completada", "cancelada"],
  en_curso: ["pendiente", "en_revision", "bloqueada", "completada", "cancelada"],
  en_revision: ["en_curso", "completada", "cancelada"],
  bloqueada: ["pendiente", "en_curso", "cancelada"],
  completada: ["en_curso"],
  cancelada: ["pendiente"],
} as const satisfies Mapa;

export const ENTREGABLE = {
  pendiente: ["en_revision"],
  en_revision: ["observado", "aprobado"],
  observado: ["en_revision"],
  aprobado: ["entregado", "en_revision"],
  entregado: ["en_revision"],
} as const satisfies Mapa;

export const GASTO = {
  pendiente: ["aprobado", "rechazado"],
  aprobado: ["pagado", "rechazado"],
  pagado: [],
  rechazado: ["pendiente"],
} as const satisfies Mapa;

export const MAPAS = { oportunidad: OPORTUNIDAD, presupuesto: PRESUPUESTO, proyecto: PROYECTO, tarea: TAREA, entregable: ENTREGABLE, gasto: GASTO } as const;
export type EstadoDe<M> = Extract<keyof M, string>;
export type EstadoOportunidad = EstadoDe<typeof OPORTUNIDAD>;
export type EstadoPresupuesto = EstadoDe<typeof PRESUPUESTO>;
export type EstadoProyecto = EstadoDe<typeof PROYECTO>;
export type EstadoTarea = EstadoDe<typeof TAREA>;
export type EstadoEntregable = EstadoDe<typeof ENTREGABLE>;
export type EstadoGasto = EstadoDe<typeof GASTO>;

export const claves = <M extends Mapa>(m: M) => Object.keys(m) as [EstadoDe<M>, ...EstadoDe<M>[]];

export const ETIQUETAS: Record<string, string> = {
  nueva: "Nueva", en_estudio: "En estudio", propuesta_enviada: "Propuesta enviada", pre_cierre: "Pre-cierre", ganada: "Ganada", perdida: "Perdida",
  borrador: "Borrador", enviado: "Enviado", aprobado: "Aprobado", rechazado: "Rechazado", reemplazado: "Reemplazado",
  en_desarrollo: "En desarrollo", congelado: "Congelado", terminado: "Terminado", cancelado: "Cancelado",
  pendiente: "Pendiente", en_curso: "En curso", en_revision: "En revisión", bloqueada: "Bloqueada", completada: "Completada", cancelada: "Cancelada",
  observado: "Observado", entregado: "Entregado", pagado: "Pagado",
  prevista: "Prevista", parcial: "Cobro parcial", cobrada: "Cobrada", vencida: "Vencida", anulada: "Anulada",
  activo: "Activo", inactivo: "Inactivo", bloqueado: "Bloqueado",
  proyecto: "Proyecto", ejecucion: "Ejecución", mantencion: "Mantención",
  baja: "Baja", media: "Media", alta: "Alta", critica: "Crítica",
  aprobada: "Aprobada", rechazada: "Rechazada", fallida: "Fallida",
  en_cola: "En cola", ejecutando: "Ejecutando", correcto: "Correcto", revision_manual: "Revisión manual", descartado: "Descartado",
  por_cumplir: "Por cumplir", cumplido: "Cumplido",
  rendicion: "Rendición", fijo: "Gasto fijo", abierto: "Abierto", resuelto: "Resuelto",
  fase: "Fase", documento: "Documento", plano: "Plano", modelo: "Modelo BIM", contrato: "Contrato", presupuesto: "Presupuesto", respaldo: "Respaldo", otro: "Otro",
};
export const etiqueta = (v: string) => ETIQUETAS[v] ?? v;

export function siguientes(entidad: keyof typeof MAPAS, desde: string): readonly string[] {
  return (MAPAS[entidad] as Mapa)[desde] ?? [];
}
export function exigirTransicion(entidad: keyof typeof MAPAS, desde: string, hacia: string): void {
  if (!siguientes(entidad, desde).includes(hacia)) {
    throw new ErrorNegocio(`No se puede pasar de "${etiqueta(desde)}" a "${etiqueta(hacia)}".`, "transicion_invalida");
  }
}
