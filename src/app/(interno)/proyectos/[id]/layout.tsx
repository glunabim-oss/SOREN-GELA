import Link from "next/link";
import type { ReactNode } from "react";
import { etiqueta, siguientes } from "@/dominio/estados";
import { listarCuotas } from "@/modulos/finanzas";
import { listarPersonas, puede } from "@/modulos/nucleo";
import { fichaProyecto, planDe } from "@/modulos/operaciones";
import { Avance, Encabezado, Estado, Fecha, opciones, personas } from "@/ui/base";
import { Campo, Dialogo, Formulario, Pestanas, SelectorEstado } from "@/ui/cliente";
import { cambiarEstadoProyecto, cambiarFase, editarProyecto } from "@/web/acciones/operaciones";
import { exigirSesion, oNoEncontrado } from "@/web/sesion";

export default async function Ficha({ children, params }: { children: ReactNode; params: Promise<{ id: string }> }) {
  const { actor } = await exigirSesion("proyectos.leer");
  const { id } = await params;
  const p = await oNoEncontrado(fichaProyecto(actor, id));
  const verFinanzas = puede(actor, "finanzas.leer"), edita = puede(actor, "proyectos.editar");
  const [{ fases }, cuotas, gente] = await Promise.all([planDe(actor, id), verFinanzas ? listarCuotas(actor, { proyectoId: id, porPagina: 100 }) : null, listarPersonas(actor)]);
  const q = cuotas?.filas.filter((c) => c.estado !== "anulada") ?? [], cobradas = q.filter((c) => c.estado === "cobrada").length, vencidas = q.filter((c) => c.estado === "vencida").length;
  const cambios = siguientes("proyecto", p.estado), abierto = p.estado === "en_desarrollo" || p.estado === "congelado";
  return <><Encabezado migas={[{ ruta: "/operaciones", texto: "Operaciones" }, { ruta: "/operaciones/proyectos", texto: "Master de proyectos" }]} titulo={<>{p.codigo} · {p.nombre}</>} descripcion={<>{puede(actor, "comercial.leer") ? <Link href={`/comercial/clientes?elemento=${p.clienteId}`}>{p.clienteNombre}</Link> : p.clienteNombre} · {etiqueta(p.tipo)}</>}>
      {edita && <><Dialogo boton="Editar"><Formulario accion={editarProyecto.bind(null, id)} limpiar={false}><Campo nombre="nombre" etiqueta="Nombre" valor={p.nombre} /><div className="par"><Campo nombre="prioridad" etiqueta="Prioridad" tipo="select" valor={p.prioridad} opciones={opciones(["baja", "media", "alta", "critica"])} /><Campo nombre="responsableId" etiqueta="Responsable" tipo="select" vacio="Sin asignar" valor={p.responsableId} opciones={personas(gente)} /></div><div className="par"><Campo nombre="inicio" etiqueta="Inicio" tipo="date" valor={p.inicio} /><Campo nombre="terminoPrevisto" etiqueta="Término previsto" tipo="date" valor={p.terminoPrevisto} /></div><Campo nombre="alcance" etiqueta="Alcance contratado" tipo="textarea" valor={p.alcance} /></Formulario></Dialogo>
        {cambios.length > 0 && <Dialogo boton="Cambiar estado" titulo="Cambiar estado general"><Formulario accion={cambiarEstadoProyecto.bind(null, id)} enviar="Cambiar estado"><Campo nombre="estado" etiqueta="Nuevo estado" tipo="select" opciones={opciones(cambios)} /><Campo nombre="motivo" etiqueta="Motivo" tipo="textarea" ayuda="Obligatorio, salvo al terminar el proyecto." /></Formulario></Dialogo>}</>}</Encabezado>
    <dl className="franja compacta"><div><dt>Estado general</dt><dd><Estado v={p.estado} />{p.estadoMotivo && <div className="minimo">{p.estadoMotivo}</div>}</dd></div>
      <div><dt>Fase técnica</dt><dd>{edita && abierto && fases.length ? <SelectorEstado etiqueta="Fase técnica" actual={p.faseActualId ?? ""} opciones={[...(p.faseActualId ? [] : [{ v: "", t: "Sin definir" }]), ...fases.map((f) => ({ v: f.id, t: `${f.orden}. ${f.nombre}` }))]} accion={cambiarFase.bind(null, id)} /> : (p.fase ?? "Sin fases")}</dd></div>
      <div><dt>Avance de tareas</dt><dd><Avance hechas={p.completadas} total={p.tareas} />{p.atrasadas > 0 && <div className="minimo aviso">{p.atrasadas} atrasadas</div>}</dd></div>
      <div><dt>{verFinanzas ? "Estado financiero" : "Término previsto"}</dt><dd>{!verFinanzas ? <Fecha v={p.terminoPrevisto} /> : !q.length ? "Sin cuotas" : <Link href={`/proyectos/${id}/finanzas`}>{cobradas} de {q.length} cuotas cobradas</Link>}{vencidas > 0 && <div className="minimo peligro">{vencidas === 1 ? "1 vencida" : `${vencidas} vencidas`}</div>}</dd></div></dl>
    <Pestanas base={`/proyectos/${id}`} items={[{ ruta: "", texto: "Plan de trabajo" }, { ruta: "/entregables", texto: "Entregables" }, { ruta: "/documentos", texto: "Documentos" }, ...(verFinanzas ? [{ ruta: "/finanzas", texto: "Finanzas" }] : []), { ruta: "/ficha", texto: "Ficha" }, { ruta: "/actividad", texto: "Actividad" }, ...(puede(actor, "portal.publicar") ? [{ ruta: "/publicacion", texto: "Publicación al cliente" }] : [])]} />
    {children}</>;
}
