import Form from "next/form";
import Link from "next/link";
import type { ReactNode } from "react";
import type { Permiso } from "@/dominio/permisos";
import { indiceProyectos } from "@/modulos/operaciones";
import { Avisos, Navegacion, type Enlace } from "@/ui/cliente";
import { LogoGela, NombreSoren } from "@/ui/marca";
import { CerrarSesion, EnlaceVersion, VigilarVersion } from "@/ui/version";
import { salir } from "@/web/acciones/cuenta";
import { instalacion } from "@/observabilidad/version";
import { exigirSesion } from "@/web/sesion";

const MENU: (Enlace & { permiso?: Permiso })[] = [
  { ruta: "/", texto: "Mi trabajo" },
  { ruta: "/comercial", texto: "Comercial", permiso: "comercial.leer", hijos: [{ ruta: "/comercial/clientes", texto: "Cartera de clientes" }, { ruta: "/comercial/oportunidades", texto: "Leads y oportunidades" }, { ruta: "/comercial/licitaciones", texto: "Licitaciones" }, { ruta: "/comercial", texto: "Panel comercial", panel: true }] },
  { ruta: "/finanzas", texto: "Finanzas", permiso: "finanzas.leer", hijos: [{ ruta: "/finanzas/cuotas", texto: "Pagos de clientes" }, { ruta: "/finanzas/cobros", texto: "Cobros reales" }, { ruta: "/finanzas/liquidaciones", texto: "Liquidación interna" }, { ruta: "/finanzas/caja", texto: "Flujo de caja" }, { ruta: "/finanzas/rendiciones", texto: "Rendiciones y reembolsos" }, { ruta: "/finanzas/gastos-fijos", texto: "Gastos fijos" }, { ruta: "/finanzas/gastos", texto: "Todos los gastos" }, { ruta: "/finanzas", texto: "Panel financiero", panel: true }] },
  { ruta: "/operaciones", texto: "Operaciones", permiso: "proyectos.leer", hijos: [{ ruta: "/operaciones", texto: "Master de proyectos" }, { ruta: "/operaciones/calendario", texto: "Calendario" }, { ruta: "/operaciones/plantillas", texto: "Plantillas" }] },
  { ruta: "/direccion", texto: "Dirección", permiso: "direccion.leer", hijos: [{ ruta: "/direccion/tareas", texto: "Tareas generales" }, { ruta: "/direccion/aprobaciones", texto: "Aprobaciones" }, { ruta: "/direccion/actividad", texto: "Registro de actividad" }, { ruta: "/direccion/automatizaciones", texto: "Automatizaciones" }, { ruta: "/direccion/liv", texto: "Acciones de LIV" }, { ruta: "/direccion", texto: "Resumen ejecutivo", panel: true }] },
  { ruta: "/documentos", texto: "Documentos", permiso: "proyectos.leer" },
  { ruta: "/configuracion", texto: "Configuración", permiso: "configuracion.administrar", hijos: [{ ruta: "/configuracion", texto: "Usuarios" }, { ruta: "/configuracion/credenciales", texto: "Credenciales" }, { ruta: "/configuracion/importacion", texto: "Importación" }] },
  { ruta: "/soporte", texto: "Soporte técnico", permiso: "soporte.diagnosticar" },
];
export default async function Interno({ children }: { children: ReactNode }) {
  const { actor, organizacion } = await exigirSesion();
  const proyectos = actor.permisos.has("proyectos.leer") ? await indiceProyectos(actor) : [];
  const enlaces = MENU.filter((m) => !m.permiso || actor.permisos.has(m.permiso)).map(({ permiso: _, ...m }) => m);
  return <Avisos><VigilarVersion version={instalacion.version} revision={instalacion.revision} usuario={actor.id ?? ""}><a className="saltar" href="#contenido">Ir al contenido</a><header className="barra"><Link href="/" className="marca"><LogoGela alto={36} /><NombreSoren alto={24} /></Link><Form action="/buscar" role="search"><label><span className="oculto">Buscar en SOREN</span><input type="search" name="q" placeholder="Buscar proyectos, clientes o tareas" /></label></Form>{instalacion.ambiente === "revision" && <strong className="barra-demo">Ambiente de revisión</strong>}{organizacion.esDemostracion && <strong className="barra-demo">Datos de demostración</strong>}</header>
  <div className="marco">
    <Navegacion enlaces={enlaces} proyectos={proyectos} pie={<><span>{actor.nombre}</span><Link href="/clave">Cambiar clave</Link><Link href="/segundo-factor">Segundo factor</Link><CerrarSesion accion={salir} /><EnlaceVersion version={instalacion.version} /></>} />
    <main id="contenido" className="contenido">{children}</main>
  </div></VigilarVersion></Avisos>;
}
