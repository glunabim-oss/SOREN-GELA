import Form from "next/form";
import { z } from "zod";
import { hoy } from "@/dominio/fechas";
import { Encabezado, uno, type Params } from "@/ui/base";
import { tableroCaja } from "@/ui/tablero/definiciones";
import { Tablero } from "@/ui/tablero/tablero";
import { exigirSesion } from "@/web/sesion";
export const metadata = { title: "Flujo de caja" };
export default async function Caja({ searchParams }: { searchParams: Promise<Params> }) {
  const { actor } = await exigirSesion("finanzas.leer"), p = await searchParams;
  const fecha = (k: string, d: string) => { const v = uno(p, k); return v && z.iso.date().safeParse(v).success ? v : d; };
  const desde = fecha("desde", `${hoy().slice(0, 4)}-01-01`), hasta = fecha("hasta", hoy());
  return <><Encabezado titulo="Flujo de caja" descripcion="Se arma solo con cobros, liquidaciones y gastos ya efectuados. No se digita aparte ni incluye cuotas previstas.">
      <Form action="/finanzas/caja" className="filtros periodo"><label>Desde<input type="date" name="desde" defaultValue={desde} /></label><label>Hasta<input type="date" name="hasta" defaultValue={hasta} /></label><button className="boton">Ver período</button></Form></Encabezado>
    <Tablero datos={await tableroCaja(actor, { desde, hasta })} /></>;
}
