import Link from "next/link";
import { indicadores, listarActividad, listarAlertas, listarPropuestas } from "@/modulos/direccion";
import { puede } from "@/modulos/nucleo";
import { Actividad, Encabezado, Estado, Indicadores, Seccion } from "@/ui/base";
import { exigirSesion } from "@/web/sesion";
export const metadata = { title: "Indicadores de Dirección" };
export default async function IndicadoresDireccion() {
  const { actor } = await exigirSesion("direccion.leer");
  const [ind, alertas, actividad, propuestas] = await Promise.all([indicadores(actor), listarAlertas(actor, 12), listarActividad(actor, { porPagina: 10 }), listarPropuestas(actor, { estado: "pendiente" })]);
  return <><Encabezado titulo="Indicadores de Dirección" descripcion="Indicadores calculados en este momento desde los registros de cada área.">{propuestas.total > 0 && puede(actor, "direccion.aprobar") && <Link className="boton principal" href="/direccion/aprobaciones">Revisar {propuestas.total} {propuestas.total === 1 ? "propuesta" : "propuestas"}</Link>}</Encabezado>
    {(["Finanzas", "Operaciones", "Comercial"] as const).map((a) => { const lista = ind.lista.filter((i) => i.area === a); return lista.length > 0 && <Seccion key={a} titulo={a}><Indicadores lista={lista} calculadoEn={ind.calculadoEn} /></Seccion>; })}
    <p className="menor tenue">No se informa rentabilidad: exige costos completos por proyecto, que todavía no se registran.</p>
    <div className="columnas"><Seccion titulo="Actividad reciente" accion={<Link href="/direccion/actividad">Ver toda</Link>}><Actividad filas={actividad.filas} conProyecto /></Seccion>
      <Seccion titulo="Alertas vigentes">{alertas.length ? <ul className="lista">{alertas.map((x) => <li key={x.id}><Link href={x.enlace}>{x.mensaje}</Link><Estado v={x.gravedad} texto={x.gravedad === "alta" ? "Atención alta" : "Atención media"} /></li>)}</ul> : <p className="tenue">No hay alertas vigentes.</p>}</Seccion></div></>;
}
