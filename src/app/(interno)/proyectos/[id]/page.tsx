import { hoy } from "@/dominio/fechas";
import { listarPersonas, puede } from "@/modulos/nucleo";
import { fichaProyecto, listarPlantillas, planDe } from "@/modulos/operaciones";
import { uno, type Params } from "@/ui/base";
import { Campo, Dialogo, Formulario } from "@/ui/cliente";
import { EnPanel, PanelTarea } from "@/ui/paneles";
import { tableroPlan } from "@/ui/tablero/definiciones";
import { Tablero } from "@/ui/tablero/tablero";
import { CamposTarea } from "@/ui/tareas";
import { aplicarPlantilla, crearTarea } from "@/web/acciones/operaciones";
import { exigirSesion, oNoEncontrado } from "@/web/sesion";
export const metadata = { title: "Plan de trabajo" };
export default async function Plan({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Params> }) {
  const { actor } = await exigirSesion("proyectos.leer");
  const { id } = await params, q = await searchParams, p = await oNoEncontrado(fichaProyecto(actor, id));
  const [datos, { fases, tareas }, gente] = await Promise.all([tableroPlan(actor, p), planDe(actor, id), listarPersonas(actor)]);
  const abierto = p.estado === "en_desarrollo" || p.estado === "congelado", principales = tareas.filter((t) => !t.padre_id);
  const plantillas = abierto && puede(actor, "proyectos.editar") && !fases.length ? await listarPlantillas(actor) : [];
  return <><Tablero key={id} datos={datos} nuevo={abierto && puede(actor, "tareas.editar") && <>
      <Dialogo boton="Nueva tarea" clase="boton principal"><Formulario accion={crearTarea.bind(null, id)} enviar="Crear tarea"><CamposTarea gente={gente} fases={fases} otras={principales} padres={principales} faseInicial={p.faseActualId} /></Formulario></Dialogo>
      {plantillas.length > 0 && <Dialogo boton="Aplicar plantilla"><Formulario accion={aplicarPlantilla.bind(null, id)} enviar="Crear plan"><Campo nombre="plantillaVersionId" etiqueta="Plantilla" tipo="select" opciones={plantillas.map((x) => ({ v: x.version_id, t: `${x.nombre} v${x.version}` }))} /><Campo nombre="inicio" etiqueta="Fecha de inicio" tipo="date" valor={p.inicio ?? hoy()} ayuda="Los vencimientos se calculan desde esta fecha." /></Formulario></Dialogo>}</>} />
    <EnPanel id={uno(q, "elemento")} de={(t) => <PanelTarea actor={actor} id={t} />} /></>;
}
