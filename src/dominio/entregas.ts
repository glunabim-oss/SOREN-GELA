/**
 * Cuatro datos que no son lo mismo: la versión (qué se ofrece a las personas), la revisión (qué código es),
 * el digest (qué imagen exacta corre) y el esquema (cuántas migraciones tiene la base).
 */
export const TIPOS_ENTREGA = { parche: "Corrección", menor: "Mejora", mayor: "Cambio mayor" } as const;
export interface Novedad { version: string; tipo: keyof typeof TIPOS_ENTREGA; novedades: string[]; /** Motivo por el que no puede instalarse sola. */ ventana?: string }

/** Lo que de verdad va ocurriendo en el servidor. Lo escribe el proceso que despliega, no SOREN. */
export const ESTADOS_DESPLIEGUE = {
  disponible: "Disponible", programada: "Programada", preparando: "Preparando", migrando: "Migrando", verificando: "Verificando", instalada: "Instalada", fallida: "Fallida", revertida: "Revertida",
} as const;
export type EstadoDespliegue = keyof typeof ESTADOS_DESPLIEGUE;
export const EN_CURSO: readonly EstadoDespliegue[] = ["preparando", "migrando", "verificando"];
