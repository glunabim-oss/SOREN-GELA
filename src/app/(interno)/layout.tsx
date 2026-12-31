import Form from "next/form";
import Link from "next/link";
import type { ReactNode } from "react";
import type { Permiso } from "@/dominio/permisos";
import { Avisos, Navegacion, type Enlace } from "@/ui/cliente";
import { LogoGela, NombreSoren } from "@/ui/marca";
import { salir } from "@/web/acciones/cuenta";
import { exigirSesion } from "@/web/sesion";

const MENU: (Enlace & { permiso?: Permiso })[] = [
  { ruta: "/", texto: "Inicio" },
  { ruta: "/comercial", texto: "Comercial", permiso: "comercial.leer", hijos: [{ ruta: "/comercial", texto: "Panel" }, { ruta: "/comercial/clientes", texto: "Clientes" }, { ruta: "/comercial/oportunidades", texto: "Oportunidades" }] },
  { ruta: "/finanzas", texto: "Finanzas", permiso: "finanzas.leer", hijos: [{ ruta: "/finanzas", texto: "Panel" }, { ruta: "/finanzas/cuotas", texto: "Cuotas" }, { ruta: "/finanzas/cobros", texto: "Cobros" }, { ruta: "/finanzas/liquidaciones", texto: "Liquidaciones" }, { ruta: "/finanzas/gastos", texto: "Gastos y rendiciones" }, { ruta: "/finanzas/caja", texto: "Flujo de caja" }] },
  { ruta: "/operaciones", texto: "Operaciones", permiso: "proyectos.leer", hijos: [{ ruta: "/operaciones", texto: "Proyectos" }, { ruta: "/operaciones/calendario", texto: "Calendario" }, { ruta: "/operaciones/plantillas", texto: "Plantillas" }] },
  { ruta: "/direccion", texto: "Dirección", permiso: "direccion.leer", hijos: [{ ruta: "/direccion", texto: "Resumen ejecutivo" }, { ruta: "/direccion/tareas", texto: "Tareas generales" }, { ruta: "/direccion/aprobaciones", texto: "Aprobaciones" }, { ruta: "/direccion/actividad", texto: "Actividad" }, { ruta: "/direccion/automatizaciones", texto: "Automatizaciones" }, { ruta: "/direccion/liv", texto: "Acciones de LIV" }] },
  { ruta: "/documentos", texto: "Documentos" },
  { ruta: "/configuracion", texto: "Configuración", permiso: "configuracion.administrar", hijos: [{ ruta: "/configuracion", texto: "Usuarios" }, { ruta: "/configuracion/credenciales", texto: "Credenciales" }, { ruta: "/configuracion/importacion", texto: "Importación" }] },
];
export default async function Interno({ children }: { children: ReactNode }) {
  const { actor, organizacion } = await exigirSesion();
  const enlaces = MENU.filter((m) => !m.permiso || actor.permisos.has(m.permiso)).map(({ permiso: _, ...m }) => m);
  return <Avisos><a className="saltar" href="#contenido">Ir al contenido</a><header className="barra"><Link href="/" className="marca"><LogoGela alto={36} /><NombreSoren alto={24} /></Link><Form action="/buscar" role="search"><label><span className="oculto">Buscar en SOREN</span><input type="search" name="q" placeholder="Buscar proyectos, clientes o tareas" /></label></Form>{organizacion.esDemostracion && <strong className="barra-demo">Datos de demostración</strong>}</header>
  <div className="marco">
    <Navegacion enlaces={enlaces} pie={<><span>{actor.nombre}</span><Link href="/clave">Cambiar clave</Link><form action={salir}><button className="boton chico">Cerrar sesión</button></form></>} />
    <main id="contenido" className="contenido">{children}</main>
  </div></Avisos>;
}
