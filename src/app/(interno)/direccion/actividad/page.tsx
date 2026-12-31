import { listarActividad } from "@/modulos/direccion";
import { Actividad, Encabezado, entero, Filtros, Paginacion, uno, type Params } from "@/ui/base";
import { exigirSesion } from "@/web/sesion";
export const metadata = { title: "Actividad" };
const ENTIDADES = [["proyecto", "Proyectos"], ["tarea", "Tareas"], ["oportunidad", "Oportunidades"], ["presupuesto", "Presupuestos"], ["cobro", "Cobros"], ["liquidacion", "Liquidaciones"], ["documento", "Documentos"], ["publicacion", "Publicaciones"], ["portal_acceso", "Accesos al portal"], ["usuario", "Cuentas"]];
export default async function Pagina({ searchParams }: { searchParams: Promise<Params> }) {
  const { actor } = await exigirSesion("direccion.leer");
  const p = await searchParams, r = await listarActividad(actor, { q: uno(p, "q"), actorTipo: uno(p, "actor"), entidad: uno(p, "entidad"), pagina: entero(p) });
  return <><Encabezado titulo="Registro de actividad" descripcion="Quién hizo qué y cuándo. Este registro no se puede editar ni borrar." /><Filtros ruta="/direccion/actividad" params={p} busca="Buscar por persona o acción" selectores={[{ nombre: "actor", etiqueta: "Actor", todos: "Todos los actores", opciones: [{ v: "usuario", t: "Personas" }, { v: "servicio", t: "LIV y servicios" }, { v: "sistema", t: "Automatización" }, { v: "cliente", t: "Clientes" }] }, { nombre: "entidad", etiqueta: "Registro", todos: "Todos los registros", opciones: ENTIDADES.map(([v, t]) => ({ v: v!, t: t! })) }]} /><Actividad filas={r.filas} conProyecto /><Paginacion p={r} ruta="/direccion/actividad" params={p} /></>;
}
