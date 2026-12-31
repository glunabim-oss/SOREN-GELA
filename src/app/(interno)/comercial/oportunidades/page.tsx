import { puede } from "@/modulos/nucleo";
import { Encabezado, uno, type Params } from "@/ui/base";
import { NuevaOportunidad } from "@/ui/comercial";
import { EnPanel, PanelOportunidad } from "@/ui/paneles";
import { tableroOportunidades } from "@/ui/tablero/definiciones";
import { Tablero } from "@/ui/tablero/tablero";
import { exigirSesion } from "@/web/sesion";
export const metadata = { title: "Leads y oportunidades" };
export default async function Oportunidades({ searchParams }: { searchParams: Promise<Params> }) {
  const { actor } = await exigirSesion("comercial.leer"), p = await searchParams;
  return <><Encabezado titulo="Leads y oportunidades" />
    <Tablero datos={await tableroOportunidades(actor, { estado: uno(p, "estado"), q: uno(p, "q") })} nuevo={puede(actor, "comercial.editar") && <NuevaOportunidad actor={actor} />} />
    <EnPanel id={uno(p, "elemento")} de={(id) => <PanelOportunidad actor={actor} id={id} />} /></>;
}
