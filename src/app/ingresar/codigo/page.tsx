import Link from "next/link";
import { redirect } from "next/navigation";
import { hayIngresoPendiente } from "@/modulos/segundofactor";
import { Acceso } from "@/ui/base";
import { Avisos, Campo, Formulario } from "@/ui/cliente";
import { confirmarIngreso } from "@/web/acciones/cuenta";
import { sesionActual, tomarCookie } from "@/web/sesion";

export const metadata = { title: "Código de ingreso" };
export default async function Codigo() {
  if (await sesionActual()) redirect("/");
  const token = await tomarCookie("ingreso");
  if (!token || !(await hayIngresoPendiente(token))) redirect("/ingresar");
  return <Acceso><h1>Escribe tu código</h1><p className="tenue">Abre la aplicación de códigos en tu celular y escribe los 6 números de SOREN.</p>
    <Avisos><Formulario accion={confirmarIngreso} enviar="Ingresar" limpiar={false}><Campo nombre="codigo" etiqueta="Código" autocompletar="one-time-code" foco /></Formulario></Avisos>
    <p className="menor tenue">¿No tienes tu celular? Escribe aquí uno de tus códigos de respaldo. Si tampoco los tienes, pide a quien administra SOREN que restablezca tu segundo factor.</p>
    <Link href="/ingresar">Volver al ingreso</Link></Acceso>;
}
