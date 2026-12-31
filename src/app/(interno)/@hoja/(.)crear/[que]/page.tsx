import { Vacio, type Params } from "@/ui/base";
import { type QueCrear } from "@/ui/crear";
import { FormularioCrear, permitido } from "@/ui/formularios";
import { Hoja } from "@/ui/hoja";
import { exigirSesion } from "@/web/sesion";
/** El mismo formulario de /crear, al costado de la pantalla en la que se estaba. */
export default async function CrearAlCostado({ params, searchParams }: { params: Promise<{ que: string }>; searchParams: Promise<Params> }) {
  const { actor } = await exigirSesion(), { que } = await params, c = permitido(actor, que);
  if (!c) return <Hoja area="direccion" titulo="Crear"><Vacio titulo="Tu cuenta no puede ingresar esto">Pídelo a quien administra SOREN.</Vacio></Hoja>;
  return <Hoja key={que} area={c.area} titulo={c.titulo} nota={"nota" in c ? c.nota : undefined}><FormularioCrear actor={actor} que={que as QueCrear} params={await searchParams} /></Hoja>;
}
