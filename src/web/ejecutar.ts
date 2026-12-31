import "server-only";
import { randomUUID } from "node:crypto";
import { refresh } from "next/cache";
import { leerNumeroLocal } from "@/dominio/dinero";
import { ErrorNegocio, ErrorValidacion } from "@/dominio/errores";
import type { Actor } from "@/modulos/nucleo";
import { sesionActual } from "./sesion";

export type Resultado =
  | { ok: true; mensaje?: string; ir?: string; revelar?: { titulo: string; valor: string; nota: string } }
  | { ok: false; error: string; campos?: Record<string, string>; codigo?: string };
export type Exito = Omit<Extract<Resultado, { ok: true }>, "ok"> | string | void;

export function aError(e: unknown): Extract<Resultado, { ok: false }> {
  if (e instanceof ErrorNegocio) return { ok: false, error: e.message, campos: e.campos, codigo: e.codigo };
  const id = randomUUID().slice(0, 8);
  console.error(`[error ${id}]`, e instanceof Error ? (e.stack ?? e.message) : e);
  return { ok: false, error: `Algo falló de nuestro lado y no se guardó nada. Vuelve a intentarlo; si persiste, informa el código ${id}.` };
}
/** Envoltura de toda acción interna: exige sesión, traduce errores y refresca la vista. */
export async function ejecutar(fn: (a: Actor) => Promise<Exito>): Promise<Resultado> {
  try {
    const s = await sesionActual();
    if (!s) return { ok: false, error: "Tu sesión terminó. Abre SOREN en otra pestaña, ingresa y vuelve a enviar: lo que escribiste sigue aquí." };
    if (s.debeCambiarClave) return { ok: false, error: "Primero debes cambiar tu clave inicial." };
    const r = await fn(s.actor);
    refresh();
    return { ok: true, ...(typeof r === "string" ? { mensaje: r } : (r ?? {})) };
  } catch (e) { return aError(e); }
}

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
