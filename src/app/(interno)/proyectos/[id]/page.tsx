import Link from "next/link";
import { hoy } from "@/dominio/fechas";
import { listarActividad } from "@/modulos/direccion";
import { listarPersonas, puede } from "@/modulos/nucleo";
import { equipo, fichaProyecto, planDe } from "@/modulos/operaciones";
import { Actividad, Estado, Fecha, personas, Seccion } from "@/ui/base";
import { BotonAccion, Campo, Dialogo, Formulario } from "@/ui/cliente";
import { agregarMiembro, quitarMiembro } from "@/web/acciones/operaciones";
import { exigirSesion, oNoEncontrado } from "@/web/sesion";
export const metadata = { title: "Proyecto" };
export default async function Resumen({ params }: { params: Promise<{ id: string }> }) {
  const { actor } = await exigirSesion("proyectos.leer");
  const { id } = await params;
  const p = await oNoEncontrado(fichaProyecto(actor, id));
  const [miembros, plan, actividad, gente] = await Promise.all([equipo(actor, id), planDe(actor, id), listarActividad(actor, { proyectoId: id, porPagina: 6 }), listarPersonas(actor)]);
  const atender = plan.tareas.filter((t) => !t.padre_id && (t.estado === "bloqueada" || t.estado === "en_curso" || t.estado === "en_revision" || (t.estado === "pendiente" && t.vence && t.vence < hoy()))).slice(0, 8);
  const hitos = plan.hitos.filter((h) => !h.cumplidoEn).slice(0, 5), edita = puede(actor, "proyectos.editar");
  return <div className="columnas"><div className="pila-g">
    <Seccion titulo="En curso y por atender" accion={<Link href={`/proyectos/${id}/plan`}>Abrir plan</Link>}>{atender.length ? <ul className="lista">{atender.map((t) => <li key={t.id}><div className="fila"><span>{t.titulo}</span><Estado v={t.estado} /></div><span className="minimo">{t.responsable ?? "Sin responsable"} · <Fecha v={t.vence} vence /></span></li>)}</ul> : <p className="tenue">No hay tareas en curso ni atrasadas.</p>}</Seccion>
    <Seccion titulo="Últimos movimientos" accion={<Link href={`/proyectos/${id}/actividad`}>Ver actividad</Link>}><Actividad filas={actividad.filas} /></Seccion>
  </div><div className="pila-g">
    <Seccion titulo="Próximos hitos">{hitos.length ? <ul className="lista">{hitos.map((h) => <li key={h.id}><div className="fila"><span>{h.nombre}</span><Fecha v={h.fecha} vence /></div></li>)}</ul> : <p className="tenue">Sin hitos pendientes.</p>}</Seccion>
    <Seccion titulo="Equipo" accion={edita && <Dialogo boton="Agregar persona" clase="boton chico"><Formulario accion={agregarMiembro.bind(null, id)} enviar="Agregar"><Campo nombre="usuarioId" etiqueta="Persona" tipo="select" vacio="Elige una persona" opciones={personas(gente)} /><Campo nombre="funcion" etiqueta="Función" placeholder="Ej.: modelación BIM" /></Formulario></Dialogo>}>{miembros.length ? <ul className="lista">{miembros.map((m) => <li key={m.id}><div className="fila"><span>{m.nombre}{m.funcion && <span className="tenue"> · {m.funcion}</span>}</span>{edita && <BotonAccion clase="boton chico texto" accion={quitarMiembro.bind(null, id, m.id)}>Quitar</BotonAccion>}</div></li>)}</ul> : <p className="tenue">Sin equipo asignado. Quienes tienen el rol Colaborador solo ven los proyectos donde participan.</p>}</Seccion>
    <Seccion titulo="Plazos"><dl className="datos"><dt>Inicio</dt><dd><Fecha v={p.inicio} /></dd><dt>Término previsto</dt><dd><Fecha v={p.terminoPrevisto} vence={p.estado === "en_desarrollo"} /></dd>{p.cerradoEn && <><dt>Cierre</dt><dd><Fecha v={p.cerradoEn} /></dd></>}<dt>Responsable</dt><dd>{p.responsable ?? "Sin asignar"}</dd></dl></Seccion>
  </div></div>;
}
