import { listarPersonas, puede } from "@/modulos/nucleo";
import { fichaProyecto, listarPlantillas, planDe, type FilaTarea } from "@/modulos/operaciones";
import { hoy } from "@/dominio/fechas";
import { Estado, Fecha, Seccion, transiciones, Vacio } from "@/ui/base";
import { BotonAccion, Campo, Dialogo, Formulario, SelectorEstado } from "@/ui/cliente";
import { CamposTarea } from "@/ui/tareas";
import { alternarHito, aplicarPlantilla, crearHito, crearTarea, editarTarea, moverTarea } from "@/web/acciones/operaciones";
import { exigirSesion, oNoEncontrado } from "@/web/sesion";
export const metadata = { title: "Plan de trabajo" };
export default async function Plan({ params }: { params: Promise<{ id: string }> }) {
  const { actor } = await exigirSesion("proyectos.leer");
  const { id } = await params;
  const p = await oNoEncontrado(fichaProyecto(actor, id));
  const [{ fases, tareas, hitos }, gente] = await Promise.all([planDe(actor, id), listarPersonas(actor)]);
  const abierto = p.estado === "en_desarrollo" || p.estado === "congelado", edita = abierto && puede(actor, "tareas.editar"), dirige = abierto && puede(actor, "proyectos.editar");
  const plantillas = dirige && !fases.length ? await listarPlantillas(actor) : [];
  const principales = tareas.filter((t) => !t.padre_id);
  const Fila = ({ t, sub }: { t: FilaTarea; sub?: boolean }) => { const cerrada = t.estado === "completada" || t.estado === "cancelada", espera = cerrada ? [] : t.requiere.filter((r) => r.estado !== "completada" && r.estado !== "cancelada");
    return <div className={`tarea ${sub ? "sub" : ""}`} data-cerrada={cerrada}><div><span className="nombre">{t.titulo}</span><div className="minimo">{t.responsable ?? "Sin responsable"}{t.prioridad !== "media" && ` · prioridad ${t.prioridad === "critica" ? "crítica" : t.prioridad}`}{espera.length > 0 && <span className="aviso"> · espera a {espera.map((r) => `«${r.titulo}»`).join(", ")}</span>}</div></div>
      <div className="menor"><Fecha v={t.vence} vence={!cerrada} /></div>{edita ? <SelectorEstado etiqueta={`Estado de ${t.titulo}`} actual={t.estado} opciones={transiciones("tarea", t.estado)} accion={moverTarea.bind(null, t.id)} /> : <Estado v={t.estado} />}
      {edita ? <Dialogo boton="Editar" clase="boton chico texto" titulo="Editar tarea"><Formulario accion={editarTarea.bind(null, t.id)} limpiar={false}><CamposTarea t={t} gente={gente} fases={fases} otras={principales.filter((o) => o.id !== t.id)} /></Formulario></Dialogo> : <span />}</div>; };
  const Grupo = ({ lista }: { lista: FilaTarea[] }) => <>{lista.map((t) => <div key={t.id}><Fila t={t} />{tareas.filter((s) => s.padre_id === t.id).map((s) => <Fila key={s.id} t={s} sub />)}</div>)}</>;
  const sueltas = principales.filter((t) => !t.fase_id);
  return <div className="pila-g"><Seccion titulo="Hitos" accion={dirige && <Dialogo boton="Agregar hito" clase="boton chico"><Formulario accion={crearHito.bind(null, id)} enviar="Agregar"><div className="par"><Campo nombre="nombre" etiqueta="Nombre" /><Campo nombre="fecha" etiqueta="Fecha" tipo="date" /></div></Formulario></Dialogo>}>{hitos.length ? <ul className="lista">{hitos.map((h) => <li key={h.id}><div className="fila"><span>{h.nombre}</span><span className="acciones"><Fecha v={h.fecha} vence={!h.cumplidoEn} /><Estado v={h.cumplidoEn ? "completada" : "pendiente"} texto={h.cumplidoEn ? "Cumplido" : "Por cumplir"} />{dirige && <BotonAccion clase="boton chico texto" accion={alternarHito.bind(null, h.id)}>{h.cumplidoEn ? "Reabrir" : "Marcar cumplido"}</BotonAccion>}</span></div></li>)}</ul> : <p className="tenue">Sin hitos definidos.</p>}</Seccion>
    <Seccion titulo="Tareas" accion={edita && <div className="acciones">{plantillas.length > 0 && <Dialogo boton="Aplicar plantilla"><Formulario accion={aplicarPlantilla.bind(null, id)} enviar="Crear plan"><Campo nombre="plantillaVersionId" etiqueta="Plantilla" tipo="select" opciones={plantillas.map((x) => ({ v: x.version_id, t: `${x.nombre} v${x.version}` }))} /><Campo nombre="inicio" etiqueta="Fecha de inicio" tipo="date" valor={p.inicio ?? hoy()} ayuda="Los vencimientos se calculan desde esta fecha." /></Formulario></Dialogo>}<Dialogo boton="Nueva tarea" clase="boton principal"><Formulario accion={crearTarea.bind(null, id)} enviar="Crear tarea"><CamposTarea gente={gente} fases={fases} otras={principales} padres={principales} faseInicial={p.faseActualId} /></Formulario></Dialogo></div>}>
      {!tareas.length && <Vacio titulo="Este proyecto no tiene tareas">Crea la primera o aplica una plantilla para partir con un plan completo.</Vacio>}
      <div className="pila-g">{fases.map((f) => { const l = principales.filter((t) => t.fase_id === f.id), hechas = l.filter((t) => t.estado === "completada").length; return <section className="fase" key={f.id}><header><h3>{f.orden}. {f.nombre}{p.faseActualId === f.id && <span className="tenue"> · fase actual</span>}</h3><span className="menor tenue">{hechas} de {l.length}</span></header><Grupo lista={l} /></section>; })}{sueltas.length > 0 && <section className="fase">{fases.length > 0 && <header><h3>Sin fase</h3></header>}<Grupo lista={sueltas} /></section>}</div></Seccion></div>;
}
