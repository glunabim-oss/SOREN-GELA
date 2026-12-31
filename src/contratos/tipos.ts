import type { CodigoError } from "@/dominio/errores";
import type { Permiso } from "@/dominio/permisos";

/**
 * Contrato de una operación que cambia datos o entrega un archivo.
 * No es solo documentación: `permisos` y `auditoria` se comparan con el código en cada revisión, y los arneses
 * fallan si una operación devuelve un error o registra una acción que su contrato no declara.
 */
export interface Contrato {
  resumen: string;
  /** Todos son necesarios. Vacío: `acceso` explica la condición. */
  permisos: readonly Permiso[];
  acceso?: string;
  entrada: string;
  precondiciones: readonly string[];
  resultado: string;
  errores: readonly CodigoError[];
  efectos?: readonly string[];
  repeticion: string;
  concurrencia: string;
  auditoria: readonly string[];
}
export interface Ficha {
  responsabilidad: string;
  /** Tablas que solo este módulo escribe. */
  tablas: readonly string[];
  /** Escrituras acordadas sobre tablas de otro módulo, con su motivo. */
  escribeFuera?: Readonly<Record<string, string>>;
  /** Módulos que puede importar. */
  usa: readonly string[];
  reglas: readonly string[];
  transacciones: string;
}
export const modulo = <const O extends Record<string, Contrato>>(ficha: Ficha, operaciones: O) => ({ ficha, operaciones });

/* Textos que se repiten con el mismo significado en varios contratos. */
export const ULTIMO_GANA = "Sin bloqueo: si dos personas editan el mismo campo, queda el último valor y la auditoría conserva ambos.";
export const DUPLICA = "Repetirla crea otro registro. La API lo evita con Idempotency-Key; la interfaz desactiva el botón mientras envía.";
export const SIN_CAMBIO = "Repetirla deja el mismo valor y agrega un evento de auditoría.";
export const PLAN_ABIERTO = "El proyecto no está terminado ni cancelado.";
export const BLOQUEA_PLAN = "Bloquea el estado del proyecto hasta confirmar: el cierre y este cambio nunca se cruzan.";
