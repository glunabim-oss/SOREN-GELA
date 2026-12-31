import Link from "next/link";
import { Acceso } from "@/ui/base";
export default function NoEncontrado() { return <Acceso><h1>No encontramos esta página</h1><p className="tenue">Puede que el registro no exista o que no tengas acceso a él.</p><Link className="boton principal" href="/">Volver al inicio</Link></Acceso>; }
