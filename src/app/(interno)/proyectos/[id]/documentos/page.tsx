import { listarDocumentos } from "@/modulos/documentos";
import { exigirProyecto, puede } from "@/modulos/nucleo";
import { Paginacion, Seccion, entero, type Params } from "@/ui/base";
import { ListaDocumentos, SubirDocumento } from "@/ui/documentos";
import { exigirSesion, oNoEncontrado } from "@/web/sesion";
export const metadata = { title: "Documentos" };
export default async function Documentos({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Params> }) {
  const { actor } = await exigirSesion("proyectos.leer");
  const { id } = await params, q = await searchParams;
  await oNoEncontrado(exigirProyecto(actor, id));
  const r = await listarDocumentos(actor, { proyectoId: id, pagina: entero(q) });
  return <Seccion titulo="Documentos del proyecto" nota="Son internos. El cliente solo ve los que incluyas en una publicación." accion={<>{puede(actor, "finanzas.editar") && <SubirDocumento destino={{ proyectoId: id, ambito: "finanzas" }} boton="Agregar respaldo financiero" />}{puede(actor, "documentos.editar") && <SubirDocumento destino={{ proyectoId: id, ambito: "proyecto" }} />}</>}><ListaDocumentos actor={actor} filas={r.filas} /><Paginacion p={r} ruta={`/proyectos/${id}/documentos`} params={q} /></Seccion>;
}
