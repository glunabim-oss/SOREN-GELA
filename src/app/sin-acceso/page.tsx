import Link from "next/link";
export const metadata = { title: "Sin acceso" };
export default function SinAcceso() { return <main className="acceso"><div><h1>No tienes acceso a esta sección</h1><p className="tenue">Si la necesitas para tu trabajo, pide a un administrador que revise tus roles.</p><Link className="boton principal" href="/">Volver al inicio</Link></div></main>; }
