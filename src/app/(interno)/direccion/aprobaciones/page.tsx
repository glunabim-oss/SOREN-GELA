import { listarPropuestas } from "@/modulos/direccion";
import { puede } from "@/modulos/nucleo";
import { Encabezado, entero, Filtros, opciones, Paginacion, uno, type Params } from "@/ui/base";
import { ListaPropuestas } from "@/ui/propuestas";
import { exigirSesion } from "@/web/sesion";
export const metadata = { title: "Aprobaciones" };
export default async function Aprobaciones({ searchParams }: { searchParams: Promise<Params> }) {
  const { actor } = await exigirSesion("direccion.leer");
  const p = await searchParams, r = await listarPropuestas(actor, { estado: uno(p, "estado"), pagina: entero(p) });
  return <><Encabezado titulo="Aprobaciones" descripcion="Una propuesta no cambia nada hasta que alguien la aprueba. Se aplica con las mismas reglas que la interfaz." /><Filtros ruta="/direccion/aprobaciones" params={p} selectores={[{ nombre: "estado", etiqueta: "Estado", todos: "Todas", opciones: opciones(["pendiente", "aprobada", "rechazada"]) }]} /><ListaPropuestas filas={r.filas} resuelve={puede(actor, "direccion.aprobar")} /><Paginacion p={r} ruta="/direccion/aprobaciones" params={p} /></>;
}
