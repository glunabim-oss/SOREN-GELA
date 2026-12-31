"use server";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { cambiarClave, cerrarSesion, iniciarSesion } from "@/modulos/identidad";
import * as sf from "@/modulos/segundofactor";
import type { Actor } from "@/modulos/nucleo";
import { canjearAcceso, cerrarSesionPortal } from "@/modulos/portal";
import { atender, campos, texto, type Resultado } from "../ejecutar";
import { guardarCookie, ipCliente, sesionActual, tomarCookie } from "../sesion";

export const ingresar = async (f: FormData): Promise<Resultado> => atender("gestion", async () => {
  const r = await iniciarSesion(texto(f, "correo") ?? "", texto(f, "clave") ?? "", await ipCliente());
  await guardarCookie(r.paso === "codigo" ? "ingreso" : "gestion", r.token);
  return { ok: true, ir: r.paso === "codigo" ? "/ingresar/codigo" : "/" };
});
export const confirmarIngreso = async (f: FormData): Promise<Resultado> => atender("gestion", async () => {
  const token = await completarIngreso(await tomarCookie("ingreso"), f);
  await tomarCookie("ingreso", true);
  await guardarCookie("gestion", token);
  return { ok: true, ir: "/" };
});
const completarIngreso = async (pendiente: string | undefined, f: FormData) => sf.completarIngreso(pendiente ?? "", campos(f), await ipCliente());
export async function salir() {
  const token = await tomarCookie("gestion", true);
  if (token) await cerrarSesion(token);
  redirect("/ingresar");
}
export const nuevaClave = async (f: FormData): Promise<Resultado> => atender("gestion", async () => {
  const s = await sesionActual();
  if (!s) return { ok: false, error: "Tu sesión terminó. Vuelve a ingresar." };
  await cambiarClave(s.actor, campos(f));
  await tomarCookie("gestion", true);
  return { ok: true, ir: "/ingresar?clave=1" };
});
/** Acciones de la propia persona sobre su segundo factor: funcionan también cuando activarlo es lo único que le falta. */
const conPersona = (fn: (a: Actor, token: string) => Promise<Resultado>) => atender("gestion", async () => {
  const s = await sesionActual();
  if (!s || s.pendiente === "clave") return { ok: false, error: s ? "Primero debes cambiar tu clave inicial." : "Tu sesión terminó. Vuelve a ingresar." };
  return fn(s.actor, (await tomarCookie("gestion"))!);
});
const entregarCodigos = (codigos: string[]): Resultado => ({ ok: true, ir: "/", revelar: { titulo: "Guarda tus códigos de respaldo", valor: codigos.join("\n"), nota: "Cada uno sirve una vez para entrar si no tienes tu celular. No se volverán a mostrar: imprímelos o guárdalos en un gestor de claves, no en el mismo celular." } });
export const prepararFactor = async (f: FormData): Promise<Resultado> => conPersona(async (a) => { await sf.preparar(a, campos(f)); refresh(); return { ok: true }; });
export const activarFactor = async (f: FormData): Promise<Resultado> => conPersona(async (a, token) => entregarCodigos((await sf.activar(a, campos(f), token)).codigos));
export const renovarCodigos = async (f: FormData): Promise<Resultado> => conPersona(async (a) => entregarCodigos((await sf.renovarCodigos(a, campos(f))).codigos));
export const desactivarFactor = async (f: FormData): Promise<Resultado> => conPersona(async (a) => { await sf.desactivar(a, campos(f)); refresh(); return { ok: true }; });
export const abrirPortal = async (token: string, _: FormData): Promise<Resultado> => atender("portal", async () => { await guardarCookie("portal", await canjearAcceso(token, await ipCliente())); return { ok: true, ir: "/portal" }; });
export async function salirPortal() {
  const token = await tomarCookie("portal", true);
  if (token) await cerrarSesionPortal(token);
  redirect("/portal");
}
