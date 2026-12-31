import { Encabezado, uno, type Params } from "@/ui/base";
import { EnPanel, PanelCuota } from "@/ui/paneles";
import { tableroCuotas } from "@/ui/tablero/definiciones";
import { Tablero } from "@/ui/tablero/tablero";
import { exigirSesion } from "@/web/sesion";
export const metadata = { title: "Pagos de clientes" };
export default async function Cuotas({ searchParams }: { searchParams: Promise<Params> }) {
  const { actor } = await exigirSesion("finanzas.leer"), p = await searchParams;
  return <><Encabezado titulo="Pagos de clientes" descripcion="Cuotas pactadas y lo efectivamente cobrado de cada una. Abre una cuota para registrar un cobro." />
    <Tablero datos={await tableroCuotas(actor, { estado: uno(p, "estado"), q: uno(p, "q") })} />
    <EnPanel id={uno(p, "elemento")} de={(id) => <PanelCuota actor={actor} id={id} />} /></>;
}
