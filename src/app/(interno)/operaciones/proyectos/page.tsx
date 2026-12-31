import { Encabezado, uno, type Params } from "@/ui/base";
import { EnPanel, PanelProyecto } from "@/ui/paneles";
import { tableroProyectos } from "@/ui/tablero/definiciones";
import { Tablero } from "@/ui/tablero/tablero";
import { exigirSesion } from "@/web/sesion";
export const metadata = { title: "Master de proyectos" };
export default async function Master({ searchParams }: { searchParams: Promise<Params> }) {
  const { actor } = await exigirSesion("proyectos.leer"), p = await searchParams;
  return <><Encabezado titulo="Master de proyectos" descripcion="El nombre abre el tablero del proyecto. Los proyectos nacen al ganar una oportunidad; los que ya están en marcha se ingresan con «Crear»." />
    <Tablero datos={await tableroProyectos(actor, { estado: uno(p, "estado"), atrasados: uno(p, "atrasados") === "1", q: uno(p, "q") })} />
    <EnPanel id={uno(p, "elemento")} de={(id) => <PanelProyecto actor={actor} id={id} />} /></>;
}
