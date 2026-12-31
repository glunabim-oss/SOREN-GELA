import { CATEGORIAS, listarDocumentos } from "@/modulos/documentos";
import { ListaDocumentos } from "@/ui/documentos";
import { Encabezado, entero, Filtros, opciones, Paginacion, uno, type Params } from "@/ui/base";
import { exigirSesion } from "@/web/sesion";
export const metadata = { title: "Documentos" };
export default async function Documentos({ searchParams }: { searchParams: Promise<Params> }) {
  const { actor } = await exigirSesion();
  const p = await searchParams;
  const r = await listarDocumentos(actor, { q: uno(p, "q"), categoria: uno(p, "categoria"), pagina: entero(p) });
  return <><Encabezado titulo="Documentos" descripcion="Archivos y enlaces de los proyectos y oportunidades a los que tienes acceso. Se suben desde la ficha de cada uno." />
    <Filtros ruta="/documentos" params={p} busca="Buscar por título o archivo" selectores={[{ nombre: "categoria", etiqueta: "Categoría", todos: "Todas las categorías", opciones: opciones(CATEGORIAS) }]} /><ListaDocumentos actor={actor} filas={r.filas} conOrigen /><Paginacion p={r} ruta="/documentos" params={p} /></>;
}
