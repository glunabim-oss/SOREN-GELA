import { redirect } from "next/navigation";
import { Avisos, Campo, Formulario } from "@/ui/cliente";
import { ingresar } from "@/web/acciones/cuenta";
import { sesionActual } from "@/web/sesion";

export const metadata = { title: "Ingresar" };
export default async function Ingresar({ searchParams }: { searchParams: Promise<{ clave?: string }> }) {
  if (await sesionActual()) redirect("/");
  return <main className="acceso"><div>
    <div className="marca"><b>SOREN</b><span>Intelligent Workspace</span></div>
    <h1>Gestión empresarial</h1>
    {(await searchParams).clave && <p className="tenue">Tu clave cambió. Ingresa con la nueva.</p>}
    <Avisos><Formulario accion={ingresar} enviar="Ingresar" limpiar={false}><Campo nombre="correo" etiqueta="Correo" tipo="email" autocompletar="username" /><Campo nombre="clave" etiqueta="Clave" tipo="password" autocompletar="current-password" /></Formulario></Avisos>
  </div></main>;
}
