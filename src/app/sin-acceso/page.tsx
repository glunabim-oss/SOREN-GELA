import Link from "next/link";
import { Acceso } from "@/ui/base";
export const metadata = { title: "Sin acceso" };
export default function SinAcceso() { return <Acceso><h1>No tienes acceso a esta sección</h1><p className="tenue">Si la necesitas para tu trabajo, pide a un administrador que revise tus roles.</p><Link className="boton principal" href="/">Volver al inicio</Link></Acceso>; }
