"use server";
import { redirect } from "next/navigation";
import { cambiarClave, cerrarSesion, iniciarSesion } from "@/modulos/identidad";
import { canjearAcceso, cerrarSesionPortal } from "@/modulos/portal";
import { aError, campos, texto, type Resultado } from "../ejecutar";
import { guardarCookie, ipCliente, sesionActual, tomarCookie } from "../sesion";

export async function ingresar(f: FormData): Promise<Resultado> {
  try { await guardarCookie("gestion", await iniciarSesion(texto(f, "correo") ?? "", texto(f, "clave") ?? "", await ipCliente())); return { ok: true, ir: "/" }; } catch (e) { return aError(e); }
}
export async function salir() {
  const token = await tomarCookie("gestion", true);
  if (token) await cerrarSesion(token);
  redirect("/ingresar");
}
export async function nuevaClave(f: FormData): Promise<Resultado> {
  try {
    const s = await sesionActual();
    if (!s) return { ok: false, error: "Tu sesión terminó. Vuelve a ingresar." };
    await cambiarClave(s.actor, campos(f));
    await tomarCookie("gestion", true);
    return { ok: true, ir: "/ingresar?clave=1" };
  } catch (e) { return aError(e); }
}
export async function abrirPortal(token: string, _: FormData): Promise<Resultado> {
  try { await guardarCookie("portal", await canjearAcceso(token, await ipCliente())); return { ok: true, ir: "/portal" }; } catch (e) { return aError(e); }
}
export async function salirPortal() {
  const token = await tomarCookie("portal", true);
  if (token) await cerrarSesionPortal(token);
  redirect("/portal");
}
