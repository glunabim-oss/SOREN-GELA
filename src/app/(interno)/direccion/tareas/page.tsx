import { claves, TAREA } from "@/dominio/estados";
import { listarPersonas } from "@/modulos/nucleo";
import { listarTareas } from "@/modulos/operaciones";
import { Encabezado, entero, Fecha, Filtros, opciones, Paginacion, Tabla, transiciones, uno, Vacio, type Params } from "@/ui/base";
import { Dialogo, Formulario, SelectorEstado } from "@/ui/cliente";
import { CamposTarea } from "@/ui/tareas";
import { crearTarea, editarTarea, moverTarea } from "@/web/acciones/operaciones";
import { exigirSesion } from "@/web/sesion";
export const metadata = { title: "Tareas generales" };
export default async function Tareas({ searchParams }: { searchParams: Promise<Params> }) {
  const { actor } = await exigirSesion("direccion.leer");
  const p = await searchParams;
  const [r, gente] = await Promise.all([listarTareas(actor, { generales: true, q: uno(p, "q"), estado: uno(p, "estado"), atrasadas: uno(p, "atrasadas") === "1", pagina: entero(p) }), listarPersonas(actor)]);
  return <><Encabezado titulo="Tareas generales" descripcion="Compromisos transversales que no pertenecen a un proyecto."><Dialogo boton="Nueva tarea" clase="boton principal"><Formulario accion={crearTarea.bind(null, null)} enviar="Crear tarea"><CamposTarea gente={gente} /></Formulario></Dialogo></Encabezado>
    <Filtros ruta="/direccion/tareas" params={p} busca="Buscar tarea" selectores={[{ nombre: "estado", etiqueta: "Estado", todos: "Todos los estados", opciones: opciones(claves(TAREA)) }]} />
    <Tabla filas={r.filas} vacio={<Vacio titulo="Sin tareas generales">Registra aquí los compromisos que cruzan áreas.</Vacio>} columnas={[{ t: "Tarea", v: (t) => <><span className="fuerte">{t.titulo}</span>{t.detalle && <div className="minimo pre">{t.detalle}</div>}</> }, { t: "Responsable", v: (t) => t.responsable ?? <span className="tenue">Sin asignar</span> }, { t: "Vence", v: (t) => <Fecha v={t.vence} vence={t.estado !== "completada" && t.estado !== "cancelada"} /> }, { t: "Estado", v: (t) => <SelectorEstado etiqueta={`Estado de ${t.titulo}`} actual={t.estado} opciones={transiciones("tarea", t.estado)} accion={moverTarea.bind(null, t.id)} /> }, { t: "Acciones", v: (t) => <Dialogo boton="Editar" clase="boton chico texto" titulo="Editar tarea"><Formulario accion={editarTarea.bind(null, t.id)} limpiar={false}><CamposTarea t={t} gente={gente} /></Formulario></Dialogo> }]} /><Paginacion p={r} ruta="/direccion/tareas" params={p} /></>;
}
