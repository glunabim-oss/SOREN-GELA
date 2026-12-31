import type { Permiso } from "./permisos";

/**
 * Quién puede ver cada tipo de evento. El permiso se guarda con el evento, así la actividad de un proyecto
 * nunca muestra más que las pantallas del área a la que pertenece el dato.
 * `null`: depende del registro y quien audita debe indicarlo (un documento puede ser financiero; una propuesta también).
 */
export const VISIBILIDAD = {
  cliente: "comercial.leer", oportunidad: "comercial.leer", presupuesto: "comercial.leer",
  cuota: "finanzas.leer", cobro: "finanzas.leer", acuerdo: "finanzas.leer", liquidacion: "finanzas.leer", gasto: "finanzas.leer", participante: "finanzas.leer",
  proyecto: "proyectos.leer", tarea: "proyectos.leer", hito: "proyectos.leer", entregable: "proyectos.leer", plantilla: "proyectos.leer", publicacion: "proyectos.leer", portal_acceso: "proyectos.leer",
  usuario: "direccion.leer", credencial: "direccion.leer", organizacion: "direccion.leer", importacion: "direccion.leer", importacion_registro: "direccion.leer", trabajo: "direccion.leer",
  soporte: "soporte.diagnosticar",
  documento: null, propuesta: null, columna: null, vista: null,
} as const satisfies Record<string, Permiso | null>;
export type Entidad = keyof typeof VISIBILIDAD;

export const VISIBILIDAD_AMBITO = { proyecto: "proyectos.leer", comercial: "comercial.leer", finanzas: "finanzas.leer" } as const satisfies Record<string, Permiso>;

export function visibilidadDe(entidad: Entidad, indicada?: Permiso): Permiso {
  const v = indicada ?? VISIBILIDAD[entidad];
  if (!v) throw new Error(`Indica quién puede ver los eventos de "${entidad}".`);
  return v;
}
