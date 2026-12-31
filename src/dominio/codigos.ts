/**
 * Código comercial del proyecto. Conserva la convención en uso:
 * ID-0167 (proyecto) · ID-002E (ejecución) · ID-004M (mantención).
 * La unicidad se controla sobre la forma normalizada, de modo que ID-165 e ID-0165 son el mismo código.
 */
export const TIPOS_PROYECTO = ["proyecto", "ejecucion", "mantencion"] as const;
export type TipoProyecto = (typeof TIPOS_PROYECTO)[number];
const SUFIJO: Record<TipoProyecto, string> = { proyecto: "", ejecucion: "E", mantencion: "M" };

export function limpiarCodigo(codigo: string): string {
  return codigo.trim().toUpperCase().replace(/\s+/g, "");
}
export function normalizarCodigo(codigo: string): string {
  const c = limpiarCodigo(codigo);
  const m = /^ID-?0*(\d+)([A-Z]?)$/.exec(c);
  return m ? `ID-${m[1]}${m[2]}` : c;
}
export function formarCodigo(tipo: TipoProyecto, correlativo: number): string {
  return tipo === "proyecto" ? `ID-${String(correlativo).padStart(4, "0")}` : `ID-${String(correlativo).padStart(3, "0")}${SUFIJO[tipo]}`;
}
export function esCodigoCanonico(codigo: string): boolean {
  return /^ID-(\d{4}|\d{3}[EM])$/.test(codigo);
}
export function tipoDesdeCodigo(codigo: string): TipoProyecto {
  const n = normalizarCodigo(codigo);
  return n.endsWith("E") ? "ejecucion" : n.endsWith("M") ? "mantencion" : "proyecto";
}
/** Separa "ID-0167 CONDOMINIO X" en código y nombre. */
export function extraerCodigo(texto: string): { codigo: string | null; nombre: string } {
  const m = /^\s*(ID-?\s?\d+[A-Z]?)\b[\s·:-]*(.*)$/i.exec(texto);
  return m ? { codigo: limpiarCodigo(m[1]!), nombre: m[2]!.trim().replace(/\s+/g, " ") } : { codigo: null, nombre: texto.trim().replace(/\s+/g, " ") };
}
