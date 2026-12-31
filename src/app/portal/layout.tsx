import Link from "next/link";
import type { ReactNode } from "react";
import { Avisos } from "@/ui/cliente";
import { salirPortal } from "@/web/acciones/cuenta";
import { visitanteActual } from "@/web/sesion";
export const metadata = { title: { default: "Portal del cliente", template: "%s · SOREN" } };
export default async function Portal({ children }: { children: ReactNode }) {
  const v = await visitanteActual();
  return <Avisos><div className="portal"><header><Link href="/portal" className="marca" style={{ padding: 0 }}><b>SOREN</b><span>Portal del cliente</span></Link>{v && <div className="acciones menor">{v.esDemostracion && <strong className="aviso">Datos de demostración</strong>}<span className="tenue">{v.nombre}, {v.cliente}</span><form action={salirPortal}><button className="boton chico">Salir</button></form></div>}</header><main className="pila-g">{children}</main></div></Avisos>;
}
