import "server-only";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { ErrorNegocio } from "@/dominio/errores";
import type { Permiso } from "@/dominio/permisos";
import { HORAS_SESION, leerSesion, MINUTOS_INGRESO, type Sesion } from "@/modulos/identidad";
import { leerVisitante } from "@/modulos/portal";

const seguro = () => (process.env.URL_GESTION ?? "").startsWith("https://");
// El prefijo __Host- obliga a HTTPS y a un único host: la cookie interna nunca llega al portal, ni al revés.
/** `ingreso`: entre la clave y el código. No es una sesión. */
type Cookie = "gestion" | "portal" | "ingreso";
export const nombreCookie = (tipo: Cookie) => `${seguro() ? "__Host-" : ""}soren_${tipo}`;
export async function guardarCookie(tipo: Cookie, token: string) {
  (await cookies()).set(nombreCookie(tipo), token, { httpOnly: true, secure: seguro(), sameSite: "lax", path: "/", maxAge: tipo === "ingreso" ? MINUTOS_INGRESO * 60 : HORAS_SESION * 3600 });
}
export async function tomarCookie(tipo: Cookie, borrar = false) {
  const c = await cookies();
  const v = c.get(nombreCookie(tipo))?.value;
  if (borrar) c.set(nombreCookie(tipo), "", { httpOnly: true, secure: seguro(), sameSite: "lax", path: "/", maxAge: 0 });
  return v;
}
export const ipCliente = async () => (await headers()).get("x-forwarded-for")?.split(",").at(-1)?.trim() || "local";

export const sesionActual = cache(async (): Promise<Sesion | null> => {
  const token = await tomarCookie("gestion");
  return token ? leerSesion(token) : null;
});
/** Para páginas internas. Sin sesión lleva al ingreso; sin permiso responde como inexistente. */
export async function exigirSesion(permiso?: Permiso): Promise<Sesion> {
  const s = await sesionActual();
  if (!s) redirect("/ingresar");
  if (s.pendiente) redirect(s.pendiente === "clave" ? "/clave" : "/segundo-factor");
  if (permiso && !s.actor.permisos.has(permiso)) redirect("/sin-acceso");
  return s;
}
export const visitanteActual = cache(async () => {
  const token = await tomarCookie("portal");
  return token ? leerVisitante(token) : null;
});
/** Convierte "no existe o no es tuyo" en la página 404. */
export async function oNoEncontrado<T>(p: Promise<T>): Promise<T> {
  try { return await p; } catch (e) {
    if (e instanceof ErrorNegocio && e.estadoHttp === 404) notFound();
    if (e instanceof ErrorNegocio && e.estadoHttp === 403) redirect("/sin-acceso");
    throw e;
  }
}
