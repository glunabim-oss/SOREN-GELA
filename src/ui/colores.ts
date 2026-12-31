import type { ColorEtiqueta } from "@/dominio/columnas";
/** Colores de las celdas de estado y de los grupos. Todos admiten texto blanco encima (contraste AA). */
const C = { gris: "#5f7190", verde: "#0a7f52", naranja: "#b45309", rojo: "#c52a2f", azul: "#0b66d8", morado: "#7a45d1", turquesa: "#0d7a8c", marino: "#0b2f63", rosa: "#b82e78", pizarra: "#44546d" };
export const PALETA = [C.azul, C.morado, C.turquesa, C.naranja, C.verde, C.rosa, C.marino, C.rojo];
/** Colores que puede elegir la empresa para sus etiquetas. */
export const colorEtiqueta = (c: ColorEtiqueta) => C[c];
const POR_VALOR: Record<string, string> = {
  nueva: C.gris, en_estudio: C.azul, propuesta_enviada: C.morado, pre_cierre: C.naranja, ganada: C.verde, perdida: C.rojo,
  en_desarrollo: C.azul, congelado: C.turquesa, terminado: C.verde, cancelado: C.pizarra,
  pendiente: C.gris, en_curso: C.naranja, en_revision: C.morado, bloqueada: C.rojo, completada: C.verde, cancelada: C.pizarra,
  observado: C.naranja, aprobado: C.azul, entregado: C.verde, pagado: C.verde, rechazado: C.rojo,
  prevista: C.gris, parcial: C.naranja, cobrada: C.verde, vencida: C.rojo, anulada: C.pizarra, por_cobrar: C.azul,
  por_distribuir: C.naranja, distribuido: C.azul, por_liquidar: C.azul, liquidado: C.verde, anulado: C.pizarra,
  activo: C.verde, inactivo: C.gris, bloqueado: C.rojo,
  baja: C.turquesa, media: C.azul, alta: C.morado, critica: C.marino,
  cobro: C.verde, liquidacion: C.morado, gasto: C.naranja,
};
export const colorDe = (v: string) => POR_VALOR[v] ?? C.gris;
/** Color estable para una persona o un valor sin color propio. */
export const colorEstable = (s: string) => PALETA[[...s].reduce((n, x) => (n * 31 + x.charCodeAt(0)) >>> 0, 7) % PALETA.length]!;
