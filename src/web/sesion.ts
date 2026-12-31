import "server-only";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { ErrorNegocio } from "@/dominio/errores";
import type { Permiso } from "@/dominio/permisos";
import { HORAS_SESION, leerSesion, type Sesion } from "@/modulos/identidad";
import { leerVisitante } from "@/modulos/portal";

const seguro = () => (process.env.URL_GESTION ?? "").startsWith("https://");
// El prefijo __Host- obliga a HTTPS y a un único host: la cookie interna nunca llega al portal, ni al revés.
export const nombreCookie = (tipo: "gestion" | "portal") => `${seguro() ? "__Host-" : ""}soren_${tipo}`;
export async function guardarCookie(tipo: "gestion" | "portal", token: string) {
  (await cookies()).set(nombreCookie(tipo), token, { httpOnly: true, secure: seguro(), sameSite: "lax", path: "/", maxAge: HORAS_SESION * 3600 });
}
export async function tomarCookie(tipo: "gestion" | "portal", borrar = false) {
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
  if (s.debeCambiarClave) redirect("/clave");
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
