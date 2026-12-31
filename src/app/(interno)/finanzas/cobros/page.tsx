import { Encabezado, uno, type Params } from "@/ui/base";
import { EnPanel, PanelCobro } from "@/ui/paneles";
import { tableroCobros } from "@/ui/tablero/definiciones";
import { Tablero } from "@/ui/tablero/tablero";
import { exigirSesion } from "@/web/sesion";
export const metadata = { title: "Cobros reales" };
export default async function Cobros({ searchParams }: { searchParams: Promise<Params> }) {
  const { actor } = await exigirSesion("finanzas.leer"), p = await searchParams;
  return <><Encabezado titulo="Cobros reales" descripcion="Dinero efectivamente recibido. Se registra desde cada cuota; aquí se distribuye, se respalda o se anula." />
    <Tablero datos={await tableroCobros(actor, { situacion: uno(p, "situacion"), mes: uno(p, "periodo") === "mes", q: uno(p, "q") })} />
    <EnPanel id={uno(p, "elemento")} de={(id) => <PanelCobro actor={actor} id={id} />} /></>;
}
