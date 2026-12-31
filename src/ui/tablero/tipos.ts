import type { ColorEtiqueta, RegistroColumna } from "@/dominio/columnas";
import { aTexto, aUnidades, formatear, type Moneda } from "@/dominio/dinero";
import { etiqueta } from "@/dominio/estados";
import { formatearFecha } from "@/dominio/fechas";
import type { IdTablero } from "@/dominio/vistas";
import type { Destino } from "@/modulos/tableros";
import type { Vista } from "@/modulos/vistas";

/** `fuera`: ya no se ofrece, pero hay filas que la conservan. */
export interface Opcion { v: string; t: string; c?: string; color?: ColorEtiqueta; fuera?: boolean }
/** Columnas que la empresa agregó a este tipo de registro. */
export interface Propias { registro: RegistroColumna; donde: string; administra: boolean; archivadas: { id: string; t: string }[] }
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
  /** Agregada por la empresa: sus datos no dependen del estado del registro. */
  propia?: boolean;
}
export interface Fila { id: string; nombre: string; detalle?: string; grupo: string; celdas: Record<string, Valor>; href?: string; externo?: boolean; fija?: string; cerrada?: boolean; opciones?: Record<string, Opcion[]>; sub?: Fila[]; comentarios?: number }
export interface Grupo { id: string; t: string; c: string; agrega?: boolean }
export interface DatosTablero {
  /** Identifica sus vistas guardadas y las preferencias de este navegador. */
  id: IdTablero;
  vistas: { lista: Vista[]; comparte: boolean };
  columnaNombre: string; columnas: Columna[]; grupos: Grupo[]; filas: Fila[];
  /** Clave de los casos de uso que editan sus celdas (src/modulos/tableros.ts). */
  editor?: string; campoNombre?: string;
  /** Columna cuyo valor es el grupo: al cambiarla, la fila cambia de grupo de inmediato. */
  columnaGrupo?: string;
  agregar?: { texto: string; destino?: Destino; elige?: { etiqueta: string; opciones: Opcion[] }; sub?: string; grupo?: string };
  kanban?: string; calendario?: string; tarjeta?: string[];
  /** Con panel, el nombre abre el detalle a la derecha sin salir del tablero. */
  panel?: boolean;
  propias?: Propias;
  busqueda?: string; filtro?: { t: string; quitar: string }; aviso?: string; vacio?: { t: string; d: string };
}

/** Un tablero antes de agregarle las vistas guardadas de quien lo abre. */
export type SinVistas = Omit<DatosTablero, "vistas">;

export const persona = (v: Valor) => (v && typeof v === "object" && "id" in v ? v : null);
export const dinero = (v: Valor) => (v && typeof v === "object" && "m" in v ? v : null);
export const avance = (v: Valor) => (v && typeof v === "object" && "de" in v ? v : null);
export const enlace = (v: Valor) => (v && typeof v === "object" && "href" in v ? v : null);
export const opcionesDe = (c: Columna, f?: Fila) => f?.opciones?.[c.id] ?? c.opciones ?? [];

const NUMERO = new Intl.NumberFormat("es-CL", { maximumFractionDigits: 4, useGrouping: "always" });
export const textoNumero = (c: Columna, n: number) => `${NUMERO.format(n)}${c.sufijo ?? ""}`;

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
  if (c.tipo === "numero") return textoNumero(c, Number(v));
  const d = dinero(v), a = avance(v);
  if (d) return formatear(d.v, d.m);
  if (a) return a.de ? `${a.n} de ${a.de}` : "Sin tareas";
  const l = enlace(v);
  if (l && c.propia) return l.href;
  return persona(v)?.t ?? l?.t ?? String(v);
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
/** Suma exacta: los decimales no se acumulan como coma flotante. */
export const sumaNumeros = (c: Columna, filas: Fila[]) => Number(aTexto(filas.reduce((s, f) => { const v = f.celdas[c.id]; return typeof v === "number" ? s + aUnidades(String(v)) : s; }, 0n)));
/** Suma por moneda, sin convertir ni mezclar. */
export function totales(c: Columna, filas: Fila[]): string[] {
  const t = new Map<Moneda, bigint>();
  for (const f of filas) { const d = dinero(f.celdas[c.id] ?? null); if (d) t.set(d.m, (t.get(d.m) ?? 0n) + aUnidades(d.v)); }
  return [...t].sort(([a], [b]) => a.localeCompare(b)).map(([m, u]) => formatear(aTexto(u), m));
}
