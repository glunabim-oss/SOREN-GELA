import { fichaProyecto } from "@/modulos/operaciones";
import { uno, type Params } from "@/ui/base";
import { EnPanel, PanelEntregable } from "@/ui/paneles";
import { tableroEntregables } from "@/ui/tablero/definiciones";
import { Tablero } from "@/ui/tablero/tablero";
import { exigirSesion, oNoEncontrado } from "@/web/sesion";
export const metadata = { title: "Entregables" };
export default async function Entregables({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Params> }) {
  const { actor } = await exigirSesion("proyectos.leer");
  const p = await oNoEncontrado(fichaProyecto(actor, (await params).id));
  return <><Tablero datos={await tableroEntregables(actor, p)} /><EnPanel id={uno(await searchParams, "elemento")} de={(id) => <PanelEntregable actor={actor} id={id} />} /></>;
}
