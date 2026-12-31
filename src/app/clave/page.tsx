import Link from "next/link";
import { redirect } from "next/navigation";
import { Avisos, Campo, Formulario } from "@/ui/cliente";
import { Acceso } from "@/ui/base";
import { nuevaClave } from "@/web/acciones/cuenta";
import { sesionActual } from "@/web/sesion";

export const metadata = { title: "Cambiar clave" };
export default async function Clave() {
  const s = await sesionActual();
  if (!s) redirect("/ingresar");
  return <Acceso><h1>Cambia tu clave</h1><p className="tenue">{s.pendiente === "clave" ? "Es tu primer ingreso: define una clave propia para continuar." : "Al guardar se cerrarán todas tus sesiones."}</p>
    <Avisos><Formulario accion={nuevaClave} enviar="Guardar clave"><Campo nombre="actual" etiqueta="Clave actual" tipo="password" autocompletar="current-password" /><Campo nombre="nueva" etiqueta="Clave nueva" tipo="password" autocompletar="new-password" ayuda="Al menos 12 caracteres." /><Campo nombre="repetir" etiqueta="Repite la clave nueva" tipo="password" autocompletar="new-password" /></Formulario></Avisos>
    {s.pendiente !== "clave" && <Link href="/">Volver sin cambios</Link>}</Acceso>;
}
