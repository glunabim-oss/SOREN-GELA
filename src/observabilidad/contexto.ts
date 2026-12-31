import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";

export type Superficie = "gestion" | "portal" | "api" | "worker" | "comando";
export interface Contexto {
  /** Une la solicitud con sus operaciones, trabajos, eventos de auditoría y errores. */
  correlacion: string;
  superficie: Superficie;
  solicitud?: string;
  organizacionId?: string;
  actorTipo?: string;
  actorId?: string | null;
  operacion?: string;
  trabajoId?: string;
  intento?: number;
  /** Lo que la operación en curso dejó en la auditoría. */
  hechos: { acciones: string[]; registros: string[]; proyectos: Set<string> };
}
// En globalThis porque Next empaqueta cada ruta por separado y todas deben compartir el mismo contexto.
const global_ = globalThis as unknown as { __sorenContexto?: AsyncLocalStorage<Contexto> };
const almacen = (global_.__sorenContexto ??= new AsyncLocalStorage<Contexto>());

export const contexto = () => almacen.getStore();
/** Deja en el registro técnico qué registro se entregó cuando la operación no cambia nada, como una descarga. */
export const anotarRegistro = (entidad: string, id: string) => { contexto()?.hechos.registros.push(`${entidad}:${id}`); };
export const nuevaCorrelacion = () => randomUUID();
export const esCorrelacion = (v: unknown): v is string => typeof v === "string" && /^[\w-]{8,64}$/.test(v);

export function enContexto<T>(parcial: Partial<Omit<Contexto, "hechos">>, fn: () => T): T {
  const base = contexto();
  const definido = Object.fromEntries(Object.entries(parcial).filter(([, v]) => v !== undefined));
  return almacen.run({ correlacion: nuevaCorrelacion(), superficie: "comando", ...base, ...definido, hechos: { acciones: [], registros: [], proyectos: new Set() } }, fn);
}

/** Operación en la que nació un error: al llegar al borde, el contexto de esa operación ya terminó. */
const origen = (globalThis as unknown as { __sorenOrigen?: WeakMap<object, string> });
const mapa = (origen.__sorenOrigen ??= new WeakMap());
export const operacionDe = (e: unknown) => (typeof e === "object" && e !== null ? mapa.get(e) : undefined);
export const anotarOrigen = (e: unknown, operacion: string) => { if (typeof e === "object" && e !== null && !mapa.has(e)) mapa.set(e, operacion); };
