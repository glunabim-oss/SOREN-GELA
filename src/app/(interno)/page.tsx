import Link from "next/link";
import { hoy, sumarDias } from "@/dominio/fechas";
import { listarAlertas, listarPropuestas } from "@/modulos/direccion";
import { puede } from "@/modulos/nucleo";
import { agenda, listarProyectos, listarTareas } from "@/modulos/operaciones";
import { Avance, Encabezado, Estado, Fecha, Seccion, Tabla, transiciones, Vacio } from "@/ui/base";
import { SelectorEstado } from "@/ui/cliente";
import { moverTarea } from "@/web/acciones/operaciones";
import { exigirSesion } from "@/web/sesion";

export const metadata = { title: "Inicio" };
export default async function Inicio() {
  const { actor } = await exigirSesion();
  const [tareas, alertas, proximos, proyectos, propuestas] = await Promise.all([
    listarTareas(actor, { mias: true, abiertas: true, porPagina: 12 }), listarAlertas(actor, 8), agenda(actor, hoy(), sumarDias(hoy(), 14)), listarProyectos(actor, { estado: "en_desarrollo", orden: "prioridad", porPagina: 6 }),
    puede(actor, "direccion.aprobar") ? listarPropuestas(actor, { estado: "pendiente" }) : null,
  ]);
  const hitos = proximos.filter((x) => x.clase !== "tarea" && !x.cumplido).slice(0, 8);
  return <><Encabezado titulo={`Hola, ${actor.nombre.split(" ")[0]}`} descripcion="Lo que requiere tu atención hoy." />
    {!!propuestas?.total && <p className="panel"><Link href="/direccion/aprobaciones">{propuestas.total === 1 ? "Hay 1 propuesta esperando" : `Hay ${propuestas.total} propuestas esperando`} aprobación</Link></p>}
    <div className="columnas"><div className="pila-g">
      <Seccion titulo="Mis tareas abiertas"><Tabla filas={tareas.filas} vacio={<Vacio titulo="No tienes tareas abiertas">Las tareas que te asignen aparecerán aquí, ordenadas por vencimiento.</Vacio>} columnas={[
        { t: "Tarea", v: (x) => <>{x.proyecto_id ? <Link className="titulo" href={`/proyectos/${x.proyecto_id}/plan`}>{x.titulo}</Link> : <span className="fuerte">{x.titulo}</span>}<div className="minimo">{x.codigo ? `${x.codigo} · ${x.proyecto}` : "Tarea general"}</div></> },
        { t: "Vence", v: (x) => <Fecha v={x.vence} vence /> }, { t: "Estado", v: (x) => <SelectorEstado etiqueta={`Estado de ${x.titulo}`} actual={x.estado} opciones={transiciones("tarea", x.estado)} accion={moverTarea.bind(null, x.id)} /> }]} /></Seccion>
      <Seccion titulo="Proyectos en desarrollo" accion={<Link href="/operaciones?estado=en_desarrollo">Ver todos</Link>}><Tabla filas={proyectos.filas} vacio={<Vacio titulo="Sin proyectos en desarrollo">Un proyecto nace al adjudicar un presupuesto aprobado.</Vacio>} columnas={[
        { t: "Proyecto", v: (p) => <><Link className="titulo" href={`/proyectos/${p.id}`}>{p.codigo} · {p.nombre}</Link><div className="minimo">{p.cliente}</div></> }, { t: "Fase", v: (p) => p.fase ?? <span className="tenue">Sin fases</span> }, { t: "Avance", v: (p) => <Avance hechas={p.completadas} total={p.tareas} /> }]} /></Seccion>
    </div><div className="pila-g">
      <Seccion titulo="Alertas">{alertas.length ? <ul className="lista">{alertas.map((x) => <li key={x.id}><Link href={x.enlace}>{x.mensaje}</Link><Estado v={x.gravedad} texto={x.gravedad === "alta" ? "Atención alta" : "Atención media"} /></li>)}</ul> : <p className="tenue">No hay alertas vigentes.</p>}</Seccion>
      <Seccion titulo="Próximas dos semanas">{hitos.length ? <ul className="lista">{hitos.map((x) => <li key={x.clase + x.id}><div className="fila"><Link href={`/proyectos/${x.proyecto_id}/${x.clase === "hito" ? "plan" : "entregables"}`}>{x.titulo}</Link><Fecha v={x.fecha} /></div><span className="minimo">{x.clase === "hito" ? "Hito" : "Entregable"} · {x.codigo}</span></li>)}</ul> : <p className="tenue">No hay hitos ni entregables con fecha en este período.</p>}</Seccion>
    </div></div></>;
}
