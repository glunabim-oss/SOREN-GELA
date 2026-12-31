import { hoy } from "@/dominio/fechas";
import { listarPersonas } from "@/modulos/nucleo";
import { listarTareas } from "@/modulos/operaciones";
import { Encabezado, uno, type Params } from "@/ui/base";
import { Dialogo, Formulario } from "@/ui/cliente";
import { Cronograma } from "@/ui/escena/cronograma";
import { EnPanel, PanelTarea } from "@/ui/paneles";
import { tableroTareas } from "@/ui/tablero/definiciones";
import { Tablero } from "@/ui/tablero/tablero";
import { CamposTarea } from "@/ui/tareas";
import { crearTarea } from "@/web/acciones/operaciones";
import { exigirSesion } from "@/web/sesion";
export const metadata = { title: "Tareas generales" };
export default async function Tareas({ searchParams }: { searchParams: Promise<Params> }) {
  const { actor } = await exigirSesion("direccion.leer"), p = await searchParams;
  const [datos, gente, abiertas] = await Promise.all([tableroTareas(actor, "generales", { q: uno(p, "q") }), listarPersonas(actor), listarTareas(actor, { generales: true, abiertas: true, porPagina: 24 })]);
  return <><Encabezado titulo="Tareas generales" descripcion="Compromisos transversales que no pertenecen a un proyecto." />
    <Cronograma tareas={abiertas.filas} hoy={hoy()} />
    <Tablero datos={datos} nuevo={<Dialogo boton="Nueva tarea" clase="boton principal"><Formulario accion={crearTarea.bind(null, null)} enviar="Crear tarea"><CamposTarea gente={gente} /></Formulario></Dialogo>} />
    <EnPanel id={uno(p, "elemento")} de={(id) => <PanelTarea actor={actor} id={id} />} /></>;
}
