import { Encabezado, Vacio, type Params } from "@/ui/base";
import { type QueCrear } from "@/ui/crear";
import { FormularioCrear, permitido } from "@/ui/formularios";
import { exigirSesion } from "@/web/sesion";
export const metadata = { title: "Crear" };
export default async function Crear({ params, searchParams }: { params: Promise<{ que: string }>; searchParams: Promise<Params> }) {
  const { actor } = await exigirSesion(), { que } = await params, c = permitido(actor, que);
  if (!c) return <Vacio titulo="Tu cuenta no puede ingresar esto">Pídelo a quien administra SOREN.</Vacio>;
  return <div className="hoja-pagina" data-area={c.area}><Encabezado titulo={c.titulo} descripcion={"nota" in c ? c.nota : undefined} /><div className="panel"><FormularioCrear actor={actor} que={que as QueCrear} params={await searchParams} /></div></div>;
}
