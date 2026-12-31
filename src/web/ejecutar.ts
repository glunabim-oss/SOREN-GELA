import "server-only";
import { refresh } from "next/cache";
import { headers } from "next/headers";
import { leerNumeroLocal } from "@/dominio/dinero";
import { ErrorNegocio, ErrorValidacion } from "@/dominio/errores";
import { type Fallo, informarFallo } from "@/modulos/incidentes";
import type { Actor } from "@/modulos/nucleo";
import type { Superficie } from "@/observabilidad/contexto";
import { sesionActual } from "./sesion";
import { enSolicitud } from "./solicitud";

export type Resultado =
  | { ok: true; mensaje?: string; ir?: string; revelar?: { titulo: string; valor: string; nota: string } }
  | { ok: false; error: string; campos?: Record<string, string>; codigo?: string };
export type Exito = Omit<Extract<Resultado, { ok: true }>, "ok"> | string | void;

/** Los errores previstos se muestran como están; los técnicos, con un código que soporte puede rastrear. */
async function aError(e: unknown): Promise<{ valor: Resultado; fallo: Fallo }> {
  const f = await informarFallo(e);
  if (!f.tecnico && e instanceof ErrorNegocio) return { fallo: f, valor: { ok: false, error: e.message, campos: e.campos, codigo: e.codigo } };
  return { fallo: f, valor: { ok: false, codigo: f.codigo, error: `${f.mensaje ?? "Algo falló de nuestro lado y no se guardó nada. Vuelve a intentarlo."} Si persiste, informa el código ${f.correlacion.slice(0, 8)}.` } };
}
/** Acción sin sesión previa (ingreso, clave, portal). */
export async function atender(superficie: Superficie, fn: () => Promise<Resultado>): Promise<Resultado> {
  return enSolicitud(superficie, await headers(), async () => { try { return { valor: await fn() }; } catch (e) { return aError(e); } });
}
/** Envoltura de toda acción interna: exige sesión, traduce errores y refresca la vista. */
export const ejecutar = (fn: (a: Actor) => Promise<Exito>): Promise<Resultado> => atender("gestion", async () => {
  const s = await sesionActual();
  if (!s) return { ok: false, error: "Tu sesión terminó. Abre SOREN en otra pestaña, ingresa y vuelve a enviar: lo que escribiste sigue aquí." };
  if (s.pendiente) return { ok: false, error: s.pendiente === "clave" ? "Primero debes cambiar tu clave inicial." : "Primero debes activar tu segundo factor. Ábrelo en otra pestaña y vuelve a enviar: lo que escribiste sigue aquí." };
  const r = await fn(s.actor);
  refresh();
  return { ok: true, ...(typeof r === "string" ? { mensaje: r } : (r ?? {})) };
});

/* Lectura de formularios */
export const texto = (f: FormData, k: string) => { const v = f.get(k); return typeof v === "string" ? v : undefined; };
export const campos = (f: FormData) => Object.fromEntries([...f.entries()].filter(([k, v]) => typeof v === "string" && !k.startsWith("$")));
export const marcado = (f: FormData, k: string) => f.get(k) === "on";
export const varios = (f: FormData, k: string) => f.getAll(k).filter((v): v is string => typeof v === "string" && v !== "");
export function numero(f: FormData, k: string): string {
  const v = texto(f, k)?.trim();
  if (!v) throw new ErrorValidacion({ [k]: "Este campo es obligatorio." });
  try { return leerNumeroLocal(v); } catch { throw new ErrorValidacion({ [k]: "Escribe un número, por ejemplo 1.250.000 o 38,5." }); }
}
export function lista(f: FormData, k: string): Record<string, string>[] {
  try { const v = JSON.parse(texto(f, k) ?? "[]"); if (Array.isArray(v)) return v; } catch { /* se informa abajo */ }
  throw new ErrorValidacion({ [k]: "No se pudo leer la lista." });
}
export function puntosDe(v: string | undefined, campo: string): string {
  try { return leerNumeroLocal(v ?? ""); } catch { throw new ErrorValidacion({ [campo]: "Hay un porcentaje que no es un número." }); }
}
