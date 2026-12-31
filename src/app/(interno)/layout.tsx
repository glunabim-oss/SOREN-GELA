import type { ReactNode } from "react";
import type { Permiso } from "@/dominio/permisos";
import { indiceProyectos } from "@/modulos/operaciones";
import { instalacion } from "@/observabilidad/version";
import { Avisos } from "@/ui/cliente";
import { type Enlace, Marco } from "@/ui/marco";
import { CerrarSesion, EnlaceVersion, VigilarVersion } from "@/ui/version";
import { salir } from "@/web/acciones/cuenta";
import { exigirSesion } from "@/web/sesion";

type Entrada = Enlace & { permiso?: Permiso };
const AREAS: Entrada[] = [
  { ruta: "/comercial", texto: "Comercial", permiso: "comercial.leer", hijos: [{ ruta: "/comercial", texto: "El río", escena: true }, { ruta: "/comercial/clientes", texto: "Cartera de clientes" }, { ruta: "/comercial/oportunidades", texto: "Leads y oportunidades" }, { ruta: "/comercial/licitaciones", texto: "Licitaciones" }, { ruta: "/comercial/panel", texto: "Panel comercial" }] },
  { ruta: "/operaciones", texto: "Operaciones", permiso: "proyectos.leer", hijos: [{ ruta: "/operaciones", texto: "La obra", escena: true }, { ruta: "/operaciones/proyectos", texto: "Master de proyectos" }, { ruta: "/operaciones/calendario", texto: "Calendario" }, { ruta: "/operaciones/plantillas", texto: "Plantillas" }] },
  { ruta: "/finanzas", texto: "Finanzas", permiso: "finanzas.leer", hijos: [{ ruta: "/finanzas", texto: "Panel financiero", escena: true }, { ruta: "/finanzas/cuotas", texto: "Pagos de clientes" }, { ruta: "/finanzas/cobros", texto: "Cobros reales" }, { ruta: "/finanzas/liquidaciones", texto: "Liquidación interna" }, { ruta: "/finanzas/caja", texto: "Flujo de caja" }, { ruta: "/finanzas/rendiciones", texto: "Rendiciones y reembolsos" }, { ruta: "/finanzas/gastos-fijos", texto: "Gastos fijos" }, { ruta: "/finanzas/gastos", texto: "Todos los gastos" }] },
  { ruta: "/direccion", texto: "Dirección", permiso: "direccion.leer", hijos: [{ ruta: "/direccion", texto: "Resumen ejecutivo", escena: true }, { ruta: "/direccion/tareas", texto: "Tareas generales" }, { ruta: "/direccion/aprobaciones", texto: "Aprobaciones" }, { ruta: "/direccion/actividad", texto: "Registro de actividad" }, { ruta: "/direccion/automatizaciones", texto: "Automatizaciones" }, { ruta: "/direccion/liv", texto: "Acciones de LIV" }] },
];
const CUENTA: Entrada[] = [
  { ruta: "/mi-trabajo", texto: "Mi trabajo", permiso: "proyectos.leer" }, { ruta: "/documentos", texto: "Documentos", permiso: "proyectos.leer" },
  { ruta: "/configuracion", texto: "Configuración", permiso: "configuracion.administrar", hijos: [{ ruta: "/configuracion", texto: "Usuarios" }, { ruta: "/configuracion/credenciales", texto: "Credenciales" }, { ruta: "/configuracion/importacion", texto: "Importación" }] },
  { ruta: "/soporte", texto: "Soporte técnico", permiso: "soporte.diagnosticar" }, { ruta: "/clave", texto: "Cambiar clave" }, { ruta: "/segundo-factor", texto: "Segundo factor" },
];
export default async function Interno({ children }: { children: ReactNode }) {
  const { actor, organizacion } = await exigirSesion();
  const proyectos = actor.permisos.has("proyectos.leer") ? await indiceProyectos(actor) : [];
  const suyos = (l: Entrada[]) => l.filter((m) => !m.permiso || actor.permisos.has(m.permiso)).map(({ permiso: _, ...m }) => m);
  return <Avisos><VigilarVersion version={instalacion.version} revision={instalacion.revision} usuario={actor.id ?? ""}><a className="saltar" href="#contenido">Ir al contenido</a>
    <Marco areas={suyos(AREAS)} cuenta={suyos(CUENTA)} proyectos={proyectos} nombre={actor.nombre} marcas={<>{instalacion.ambiente === "revision" && <strong className="barra-demo">Ambiente de revisión</strong>}{organizacion.esDemostracion && <strong className="barra-demo">Datos de demostración</strong>}</>} pie={<><EnlaceVersion version={instalacion.version} /><CerrarSesion accion={salir} /></>}>{children}</Marco></VigilarVersion></Avisos>;
}
