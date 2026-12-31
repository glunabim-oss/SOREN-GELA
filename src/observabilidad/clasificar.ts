import { CATALOGO, type CodigoError, ErrorDependencia, ErrorNegocio } from "@/dominio/errores";
import { causaRaiz } from "./registro";

/** Traduce cualquier error a un código del catálogo y dice si es un fallo técnico, que debe registrarse como incidente. */
export function clasificar(e: unknown): { codigo: CodigoError; dependencia?: string; tecnico: boolean; mensaje?: string } {
  if (e instanceof ErrorDependencia) return { codigo: e.codigo, dependencia: e.dependencia, tecnico: true, mensaje: e.message };
  if (e instanceof ErrorNegocio) return { codigo: e.codigo, tecnico: false, mensaje: e.message };
  const { code = "", message = "" } = causaRaiz(e);
  const base = (codigo: CodigoError, mensaje: string) => ({ codigo, dependencia: "base", tecnico: true, mensaje });
  if (code === "40001" || code === "40P01") return base("transaccion_rechazada", "Otra persona modificó lo mismo a la vez y tu cambio no se guardó. Vuelve a intentarlo.");
  if (code === "57014" || /statement timeout|Query read timeout/i.test(message)) return base("tiempo_agotado", "La operación tardó demasiado y se canceló sin guardar nada. Vuelve a intentarlo.");
  if (code === "42501") return base("permiso_de_base", "SOREN no pudo completar la operación por un problema de configuración. No se guardó nada.");
  if (code === "53100" || code === "ENOSPC") return base("espacio_agotado", "El servidor se quedó sin espacio y no pudo guardar. Avisa a soporte.");
  if (/^(08|57P0|53300)/.test(code) || /^(ECONNREFUSED|ECONNRESET|ENOTFOUND|EPIPE|ETIMEDOUT|EAI_AGAIN)$/.test(code) || /Connection terminated|timeout exceeded when trying to connect|Client has encountered a connection error/i.test(message))
    return base("base_no_disponible", "SOREN no puede acceder a sus datos en este momento. No se guardó nada; vuelve a intentarlo en unos minutos.");
  return { codigo: "interno", tecnico: true };
}
export const estadoHttp = (codigo: CodigoError) => CATALOGO[codigo].http;
