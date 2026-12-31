import type { ReactNode } from "react";
import type { Permiso } from "@/dominio/permisos";
import { indiceProyectos } from "@/modulos/operaciones";
import { conteos, type Edificio, edificio, porAtender } from "@/modulos/panorama";
import { instalacion } from "@/observabilidad/version";
import { Avisos } from "@/ui/cliente";
import { CREAR, type QueCrear } from "@/ui/crear";
import type { Area } from "@/ui/escena/pisos";
import { permitido } from "@/ui/formularios";
import { type Enlace, Marco } from "@/ui/marco";
import { CerrarSesion, EnlaceVersion, VigilarVersion } from "@/ui/version";
import { salir } from "@/web/acciones/cuenta";
import { exigirSesion } from "@/web/sesion";

type Entrada = Omit<Enlace, "hijos"> & { permiso?: Permiso; hijos?: (Enlace & { permiso?: Permiso })[] };
/** Los tableros de cada departamento, en el orden en que se trabajan. El primero es su vista propia. */
const AREAS: Entrada[] = [
  { ruta: "/comercial", texto: "Comercial", permiso: "comercial.leer", hijos: [{ ruta: "/comercial", texto: "El río" }, { ruta: "/comercial/clientes", texto: "Cartera de clientes" }, { ruta: "/comercial/oportunidades", texto: "Leads y oportunidades" }, { ruta: "/comercial/licitaciones", texto: "Licitaciones" }, { ruta: "/comercial/panel", texto: "Indicadores" }] },
  { ruta: "/operaciones", texto: "Operaciones", permiso: "proyectos.leer", hijos: [{ ruta: "/operaciones", texto: "La obra" }, { ruta: "/operaciones/proyectos", texto: "Master de proyectos" }, { ruta: "/operaciones/calendario", texto: "Calendario" }, { ruta: "/operaciones/plantillas", texto: "Plantillas" }] },
  { ruta: "/finanzas", texto: "Finanzas", permiso: "finanzas.leer", hijos: [{ ruta: "/finanzas", texto: "Cobros y reparto" }, { ruta: "/finanzas/cuotas", texto: "Pagos de clientes" }, { ruta: "/finanzas/cobros", texto: "Cobros reales" }, { ruta: "/finanzas/liquidaciones", texto: "Liquidación interna" }, { ruta: "/finanzas/caja", texto: "Flujo de caja" }, { ruta: "/finanzas/rendiciones", texto: "Rendiciones" }, { ruta: "/finanzas/gastos-fijos", texto: "Gastos fijos" }, { ruta: "/finanzas/gastos", texto: "Todos los gastos" }, { ruta: "/finanzas/indicadores", texto: "Indicadores" }] },
  { ruta: "/direccion", texto: "Dirección", permiso: "direccion.leer", hijos: [{ ruta: "/direccion", texto: "Panorama" }, { ruta: "/direccion/tareas", texto: "Tareas generales" }, { ruta: "/direccion/codigos", texto: "Registro de ID" }, { ruta: "/direccion/liquidaciones", texto: "Liquidaciones por proyecto", permiso: "finanzas.leer" }, { ruta: "/direccion/aprobaciones", texto: "Aprobaciones" }, { ruta: "/direccion/indicadores", texto: "Indicadores" }, { ruta: "/direccion/actividad", texto: "Historial" }, { ruta: "/direccion/automatizaciones", texto: "Automatizaciones" }, { ruta: "/direccion/liv", texto: "Acciones de LIV" }] },
];
const CUENTA: Entrada[] = [
  { ruta: "/mi-trabajo", texto: "Mi trabajo", permiso: "proyectos.leer" }, { ruta: "/documentos", texto: "Documentos", permiso: "proyectos.leer" },
  { ruta: "/configuracion", texto: "Configuración", permiso: "configuracion.administrar", hijos: [{ ruta: "/configuracion", texto: "Usuarios" }, { ruta: "/configuracion/credenciales", texto: "Credenciales" }, { ruta: "/configuracion/importacion", texto: "Importación" }] },
  { ruta: "/soporte", texto: "Soporte técnico", permiso: "soporte.diagnosticar" }, { ruta: "/clave", texto: "Cambiar clave" }, { ruta: "/segundo-factor", texto: "Segundo factor" },
];
/** Lo esencial de cada área en una frase, junto a su nombre. */
const frases = (d: Edificio): Partial<Record<string, string>> => ({
  comercial: d.comercial && (d.comercial.abiertas ? `${d.comercial.neto.length ? `${d.comercial.neto.join(" y ")} en ` : ""}${d.comercial.abiertas} ${d.comercial.abiertas === 1 ? "oportunidad abierta" : "oportunidades abiertas"}` : "Sin oportunidades abiertas"),
  operaciones: d.operaciones && (d.operaciones.enObra ? `${d.operaciones.enObra} ${d.operaciones.enObra === 1 ? "proyecto" : "proyectos"} en desarrollo` : "Sin proyectos en desarrollo"),
  finanzas: d.finanzas && (d.finanzas.porCobrar.length ? `${d.finanzas.porCobrar.join(" y ")} por cobrar a clientes` : "Nada por cobrar a clientes"),
  direccion: d.direccion && "De la propuesta al reparto",
});
export default async function Interno({ children, hoja }: { children: ReactNode; hoja: ReactNode }) {
  const { actor, organizacion } = await exigirSesion(), puede = (p?: Permiso) => !p || actor.permisos.has(p);
  const [proyectos, d, cuantos] = await Promise.all([puede("proyectos.leer") ? indiceProyectos(actor) : [], edificio(actor), conteos(actor)]), avisos = porAtender(d);
  const suyos = (l: Entrada[]): Enlace[] => l.filter((m) => puede(m.permiso)).map(({ permiso: _, hijos, ...m }) => ({ ...m, ...(hijos && { hijos: suyos(hijos) }) }));
  const areas = suyos(AREAS), pisos = areas.map((a) => { const area = a.ruta.slice(1) as Area; return { area, ruta: a.ruta, texto: a.texto, aviso: avisos[area] }; });
  const crear = pisos.map((p) => ({ area: p.area, texto: p.texto, items: (Object.keys(CREAR) as QueCrear[]).filter((q) => CREAR[q].area === p.area && permitido(actor, q)).map((q) => ({ ruta: `/crear/${q}`, texto: CREAR[q].texto })) })).filter((g) => g.items.length);
  return <Avisos><VigilarVersion version={instalacion.version} revision={instalacion.revision} usuario={actor.id ?? ""}><a className="saltar" href="#contenido">Ir al contenido</a>
    <Marco areas={areas} pisos={pisos} frases={frases(d)} conteos={cuantos} crear={crear} cuenta={suyos(CUENTA)} proyectos={proyectos} nombre={actor.nombre} marcas={<>{instalacion.ambiente === "revision" && <strong className="barra-demo">Ambiente de revisión</strong>}{organizacion.esDemostracion && <strong className="barra-demo">Datos de demostración</strong>}</>} pie={<><EnlaceVersion version={instalacion.version} /><CerrarSesion accion={salir} /></>}>{children}</Marco>{hoja}</VigilarVersion></Avisos>;
}
