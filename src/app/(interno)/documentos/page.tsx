import { Encabezado, uno, type Params } from "@/ui/base";
import { tableroDocumentos } from "@/ui/tablero/definiciones";
import { Tablero } from "@/ui/tablero/tablero";
import { exigirSesion } from "@/web/sesion";
export const metadata = { title: "Documentos" };
export default async function Documentos({ searchParams }: { searchParams: Promise<Params> }) {
  const { actor } = await exigirSesion("proyectos.leer");
  return <><Encabezado titulo="Documentos" descripcion="Archivos y enlaces a los que tienes acceso. Se suben y actualizan desde su proyecto u oportunidad." />
    <Tablero datos={await tableroDocumentos(actor, { q: uno(await searchParams, "q") })} /></>;
}
