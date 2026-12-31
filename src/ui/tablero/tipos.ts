import { aTexto, aUnidades, formatear, type Moneda } from "@/dominio/dinero";
import { etiqueta } from "@/dominio/estados";
import { formatearFecha } from "@/dominio/fechas";
import type { Destino } from "@/modulos/tableros";

export interface Opcion { v: string; t: string; c?: string }
export type Valor = string | number | boolean | null | { m: Moneda; v: string } | { n: number; de: number } | { id: string; t: string } | { t: string; href: string };
export interface Pedido { titulo: string; enviar?: string; nota?: string; campos: { nombre: string; etiqueta: string; tipo?: "text" | "date" | "textarea"; valor?: string; ayuda?: string }[] }
export interface Columna {
  id: string; t: string; ancho?: number;
  tipo: "texto" | "estado" | "opcion" | "persona" | "fecha" | "dinero" | "numero" | "avance" | "enlace" | "si";
  /** Editable en la celda. El servidor vuelve a comprobar permiso y reglas. */
  edita?: boolean;
  /** Se puede dejar sin valor. */
  vaciable?: boolean;
  opciones?: Opcion[];
  /** Datos que exige pasar a un valor ("*" = cualquiera), por ejemplo el motivo de una pérdida. */
  pide?: Record<string, Pedido>;
  /** En fechas: marca en rojo lo vencido. En números: se suma al pie. */
  vence?: boolean; suma?: boolean; sufijo?: string;
  nota?: string; oculta?: boolean;
}
export interface Fila { id: string; nombre: string; detalle?: string; grupo: string; celdas: Record<string, Valor>; href?: string; externo?: boolean; fija?: string; cerrada?: boolean; opciones?: Record<string, Opcion[]>; sub?: Fila[]; comentarios?: number }
export interface Grupo { id: string; t: string; c: string; agrega?: boolean }
export interface DatosTablero {
  /** Identifica las preferencias de vista guardadas en este navegador. */
  id: string;
  columnaNombre: string; columnas: Columna[]; grupos: Grupo[]; filas: Fila[];
  /** Clave de los casos de uso que editan sus celdas (src/modulos/tableros.ts). */
  editor?: string; campoNombre?: string;
  /** Columna cuyo valor es el grupo: al cambiarla, la fila cambia de grupo de inmediato. */
  columnaGrupo?: string;
  agregar?: { texto: string; destino?: Destino; elige?: { etiqueta: string; opciones: Opcion[] }; sub?: string; grupo?: string };
  kanban?: string; calendario?: string; tarjeta?: string[];
  /** Con panel, el nombre abre el detalle a la derecha sin salir del tablero. */
  panel?: boolean;
  busqueda?: string; filtro?: { t: string; quitar: string }; aviso?: string; vacio?: { t: string; d: string };
}

export const persona = (v: Valor) => (v && typeof v === "object" && "id" in v ? v : null);
export const dinero = (v: Valor) => (v && typeof v === "object" && "m" in v ? v : null);
export const avance = (v: Valor) => (v && typeof v === "object" && "de" in v ? v : null);
export const enlace = (v: Valor) => (v && typeof v === "object" && "href" in v ? v : null);
export const opcionesDe = (c: Columna, f?: Fila) => f?.opciones?.[c.id] ?? c.opciones ?? [];

/** Valor simple con que se filtra, agrupa y compara. */
export function claveDe(c: Columna, f: Fila): string {
  const v = f.celdas[c.id] ?? null;
  if (c.tipo === "persona") return persona(v)?.id ?? "";
  if (c.tipo === "enlace") return enlace(v)?.t ?? "";
  if (c.tipo === "si") return v ? "si" : "no";
  return v === null || typeof v === "object" ? "" : String(v);
}
export function textoDe(c: Columna, f: Fila): string {
  const v = f.celdas[c.id] ?? null;
  if (v === null) return "";
  if (c.tipo === "estado" || c.tipo === "opcion") return opcionesDe(c, f).find((o) => o.v === v)?.t ?? etiqueta(String(v));
  if (c.tipo === "fecha") return formatearFecha(String(v));
  if (c.tipo === "si") return v ? "Sí" : "No";
  if (c.tipo === "numero") return `${String(v).replace(".", ",")}${c.sufijo ?? ""}`;
  const d = dinero(v), a = avance(v);
  if (d) return formatear(d.v, d.m);
  if (a) return a.de ? `${a.n} de ${a.de}` : "Sin tareas";
  return persona(v)?.t ?? enlace(v)?.t ?? String(v);
}
export function comparar(c: Columna, a: Fila, b: Fila): number {
  const [x, y] = [a.celdas[c.id] ?? null, b.celdas[c.id] ?? null];
  if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
  const [dx, dy] = [dinero(x), dinero(y)];
  if (dx && dy) { if (dx.m !== dy.m) return dx.m.localeCompare(dy.m); const n = aUnidades(dx.v) - aUnidades(dy.v); return n < 0n ? -1 : n > 0n ? 1 : 0; }
  const [ax, ay] = [avance(x), avance(y)];
  if (ax && ay) return (ax.de ? ax.n / ax.de : -1) - (ay.de ? ay.n / ay.de : -1);
  if (typeof x === "number" && typeof y === "number") return x - y;
  if (c.tipo === "fecha") return String(x).localeCompare(String(y));
  const orden = opcionesDe(c, a);
  if (c.tipo === "estado" && c.opciones) return orden.length ? c.opciones.findIndex((o) => o.v === x) - c.opciones.findIndex((o) => o.v === y) : 0;
  return textoDe(c, a).localeCompare(textoDe(c, b), "es", { numeric: true });
}
/** Suma por moneda, sin convertir ni mezclar. */
export function totales(c: Columna, filas: Fila[]): string[] {
  const t = new Map<Moneda, bigint>();
  for (const f of filas) { const d = dinero(f.celdas[c.id] ?? null); if (d) t.set(d.m, (t.get(d.m) ?? 0n) + aUnidades(d.v)); }
  return [...t].sort(([a], [b]) => a.localeCompare(b)).map(([m, u]) => formatear(aTexto(u), m));
}
