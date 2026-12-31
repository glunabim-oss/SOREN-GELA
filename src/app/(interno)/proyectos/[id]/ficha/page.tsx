import Link from "next/link";
import { referenciasDe } from "@/modulos/migracion";
import { listarPersonas, puede } from "@/modulos/nucleo";
import { equipo, fichaProyecto, planDe } from "@/modulos/operaciones";
import { Estado, Fecha, personas, Seccion } from "@/ui/base";
import { BotonAccion, Campo, Dialogo, Formulario } from "@/ui/cliente";
import { agregarMiembro, alternarHito, crearHito, quitarMiembro } from "@/web/acciones/operaciones";
import { exigirSesion, oNoEncontrado } from "@/web/sesion";
export const metadata = { title: "Ficha del proyecto" };
export default async function Ficha({ params }: { params: Promise<{ id: string }> }) {
  const { actor } = await exigirSesion("proyectos.leer");
  const { id } = await params;
  const p = await oNoEncontrado(fichaProyecto(actor, id));
  const [miembros, { hitos }, gente, refs] = await Promise.all([equipo(actor, id), planDe(actor, id), listarPersonas(actor), referenciasDe(actor, id)]);
  const edita = puede(actor, "proyectos.editar"), dirige = edita && (p.estado === "en_desarrollo" || p.estado === "congelado"), com = puede(actor, "comercial.leer");
  return <div className="columnas"><div className="pila-g"><Seccion titulo="Alcance contratado">{p.alcance ? <p className="pre">{p.alcance}</p> : <p className="tenue">Sin alcance registrado. Agrégalo con el botón Editar.</p>}</Seccion>
    <Seccion titulo="Origen"><dl className="datos"><dt>Cliente</dt><dd>{com ? <Link href={`/comercial/clientes?elemento=${p.clienteId}`}>{p.clienteNombre}</Link> : p.clienteNombre}</dd><dt>Oportunidad</dt><dd>{p.oportunidadId ? (com ? <Link href={`/comercial/oportunidades?elemento=${p.oportunidadId}`}>{p.oportunidad}</Link> : p.oportunidad) : "Sin origen comercial en SOREN"}</dd>{com && <><dt>Presupuesto aprobado</dt><dd>{p.version ? `Versión ${p.version}` : "No disponible"}</dd></>}<dt>Plantilla</dt><dd>{p.plantilla ?? "Sin plantilla"}</dd><dt>Referencias en Monday</dt><dd>{refs.length ? refs.map((r) => <div key={r.id}>{r.url?.startsWith("https://") ? <a href={r.url} target="_blank" rel="noreferrer">Tablero {r.tableroId}</a> : `Tablero ${r.tableroId}`}{r.elementoId && `, elemento ${r.elementoId}`}</div>) : "Ninguna"}</dd></dl></Seccion></div><div className="pila-g">
    <Seccion titulo="Hitos" accion={dirige && <Dialogo boton="Agregar hito" clase="boton chico"><Formulario accion={crearHito.bind(null, id)} enviar="Agregar"><div className="par"><Campo nombre="nombre" etiqueta="Nombre" /><Campo nombre="fecha" etiqueta="Fecha" tipo="date" /></div></Formulario></Dialogo>}>{hitos.length ? <ul className="lista">{hitos.map((h) => <li key={h.id}><div className="fila"><span>{h.nombre}</span><span className="acciones"><Fecha v={h.fecha} vence={!h.cumplidoEn} /><Estado v={h.cumplidoEn ? "completada" : "pendiente"} texto={h.cumplidoEn ? "Cumplido" : "Por cumplir"} />{dirige && <BotonAccion clase="boton chico texto" accion={alternarHito.bind(null, h.id)}>{h.cumplidoEn ? "Reabrir" : "Marcar cumplido"}</BotonAccion>}</span></div></li>)}</ul> : <p className="tenue">Sin hitos definidos.</p>}</Seccion>
    <Seccion titulo="Equipo" accion={edita && <Dialogo boton="Agregar persona" clase="boton chico"><Formulario accion={agregarMiembro.bind(null, id)} enviar="Agregar"><Campo nombre="usuarioId" etiqueta="Persona" tipo="select" vacio="Elige una persona" opciones={personas(gente)} /><Campo nombre="funcion" etiqueta="Función" placeholder="Ej.: modelación BIM" /></Formulario></Dialogo>}>{miembros.length ? <ul className="lista">{miembros.map((m) => <li key={m.id}><div className="fila"><span>{m.nombre}{m.funcion && <span className="tenue"> · {m.funcion}</span>}</span>{edita && <BotonAccion clase="boton chico texto" accion={quitarMiembro.bind(null, id, m.id)}>Quitar</BotonAccion>}</div></li>)}</ul> : <p className="tenue">Sin equipo asignado. Quienes tienen el rol Colaborador solo ven los proyectos donde participan.</p>}</Seccion>
    <Seccion titulo="Plazos"><dl className="datos"><dt>Inicio</dt><dd><Fecha v={p.inicio} /></dd><dt>Término previsto</dt><dd><Fecha v={p.terminoPrevisto} vence={p.estado === "en_desarrollo"} /></dd>{p.cerradoEn && <><dt>Cierre</dt><dd><Fecha v={p.cerradoEn} /></dd></>}<dt>Responsable</dt><dd>{p.responsable ?? "Sin asignar"}</dd></dl></Seccion>
  </div></div>;
}
