import Link from "next/link";
export default function NoEncontrado() { return <main className="acceso"><div><h1>No encontramos esta página</h1><p className="tenue">Puede que el registro no exista o que no tengas acceso a él.</p><Link className="boton principal" href="/">Volver al inicio</Link></div></main>; }
