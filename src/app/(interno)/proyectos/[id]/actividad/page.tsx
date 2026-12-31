import { listarActividad } from "@/modulos/direccion";
import { Actividad, entero, Paginacion, Seccion, type Params } from "@/ui/base";
import { exigirSesion, oNoEncontrado } from "@/web/sesion";
export const metadata = { title: "Actividad" };
export default async function Pagina({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Params> }) {
  const { actor } = await exigirSesion("proyectos.leer");
  const { id } = await params, q = await searchParams;
  const r = await oNoEncontrado(listarActividad(actor, { proyectoId: id, pagina: entero(q) }));
  return <Seccion titulo="Actividad"><Actividad filas={r.filas} /><Paginacion p={r} ruta={`/proyectos/${id}/actividad`} params={q} /></Seccion>;
}
