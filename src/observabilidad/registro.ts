import { contexto } from "./contexto";
import { instalacion } from "./version";

/**
 * Registro técnico: una línea JSON por evento en la salida estándar. Sirve para diagnosticar, no reemplaza a la auditoría.
 * Nunca recibe cuerpos de solicitudes ni documentos. Lo que parece un secreto se omite, aunque llegue por error.
 */
export type Nivel = "detalle" | "info" | "aviso" | "error";
const ORDEN: Record<Nivel | "nada", number> = { detalle: 0, info: 1, aviso: 2, error: 3, nada: 4 };
const minimo = () => ORDEN[(process.env.REGISTRO_NIVEL as Nivel) ?? "info"] ?? 1;

const CLAVE_SENSIBLE = /clave|secreto|token|cookie|authorization|password|contrasena|hash|correo|cuerpo|params/i;
const PATRONES: [RegExp, string][] = [
  [/\b(postgres(?:ql)?|https?):\/\/[^\s:@/]+:[^\s@/]+@/gi, "$1://[omitido]@"],
  [/\bsoren_[0-9a-f]{12}_[\w-]+/g, "[credencial omitida]"],
  [/\bBearer\s+\S+/gi, "Bearer [omitido]"],
  [/\/portal\/acceso\/[\w-]+/g, "/portal/acceso/[omitido]"],
  [/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[correo omitido]"],
  // Cualquier cadena larga sin espacios que mezcle letras y números se trata como credencial. Los UUID se conservan.
  [/\b(?![0-9a-f]{8}-)(?=[\w-]*\d)(?=[\w-]*[A-Za-z])[\w-]{40,}\b/g, "[omitido]"],
];
export function sanear(v: unknown, profundidad = 0): unknown {
  if (typeof v === "string") { const s = PATRONES.reduce((x, [p, r]) => x.replace(p, r), v); return s.length > 500 ? `${s.slice(0, 500)}…` : s; }
  if (v === null || typeof v !== "object") return typeof v === "bigint" ? v.toString() : v;
  if (v instanceof Date) return v.toISOString();
  if (profundidad > 7) return "[…]";
  if (Array.isArray(v)) return v.slice(0, 50).map((x) => sanear(x, profundidad + 1));
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, CLAVE_SENSIBLE.test(k) && typeof x !== "boolean" ? "[omitido]" : sanear(x, profundidad + 1)]));
}

interface ErrorBase { message?: string; code?: string; constraint?: string; table?: string; severity?: string; cause?: unknown; stack?: string; name?: string }
/** El error original. Drizzle lo envuelve en otro cuyo mensaje incluye la consulta y sus valores: ese mensaje no se registra. */
export function causaRaiz(e: unknown): ErrorBase {
  let x = e as ErrorBase;
  while (x?.cause && typeof x.cause === "object") x = x.cause as ErrorBase;
  // Al fallar por varias direcciones, Node agrupa los errores de conexión.
  const varios = (x as { errors?: ErrorBase[] })?.errors;
  return varios?.[0] ?? x ?? {};
}
/** Lo útil para diagnosticar, sin los valores de la consulta. `detail` de PostgreSQL se descarta porque repite datos. */
export function describirError(e: unknown) {
  const x = causaRaiz(e);
  const pila = (e instanceof Error ? e.stack : undefined)?.split("\n").filter((l) => /^\s+at /.test(l)).slice(0, 8).map((l) => l.trim());
  // Los errores de conversión (clase 22) citan entre comillas el valor recibido.
  const texto = String(x.message ?? e), mensaje = x.code?.startsWith("22") ? texto.replace(/"[^"]*"/g, "[valor]") : texto;
  return { clase: x.name ?? typeof e, mensaje: sanear(mensaje) as string, codigoBase: x.code, restriccion: x.constraint, tabla: x.table, pila };
}

export function registrar(nivel: Nivel, evento: string, datos: Record<string, unknown> = {}) {
  if (ORDEN[nivel] < minimo()) return;
  const c = contexto();
  const linea = JSON.stringify({
    ts: new Date().toISOString(), nivel, evento, ...instalacion,
    ...(c && { superficie: c.superficie, correlacion: c.correlacion, solicitud: c.solicitud, operacion: c.operacion, organizacion: c.organizacionId, actorTipo: c.actorTipo, actor: c.actorId ?? undefined, trabajo: c.trabajoId, intento: c.intento }),
    ...(sanear(datos) as object),
  });
  (nivel === "error" ? process.stderr : process.stdout).write(`${linea}\n`);
}
