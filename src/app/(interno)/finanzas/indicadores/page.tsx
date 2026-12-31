import Link from "next/link";
import { indicadores } from "@/modulos/direccion";
import { listarCobros, listarCuotas } from "@/modulos/finanzas";
import { Encabezado, Indicadores, Seccion } from "@/ui/base";
import { TablaCobros, TablaCuotas } from "@/ui/finanzas";
import { exigirSesion } from "@/web/sesion";
export const metadata = { title: "Indicadores de Finanzas" };
export default async function IndicadoresFinanzas() {
  const { actor } = await exigirSesion("finanzas.leer");
  const [ind, cuotas, cobros] = await Promise.all([indicadores(actor, "Finanzas"), listarCuotas(actor, { estado: "por_cobrar", porPagina: 8 }), listarCobros(actor, { situacion: "por_distribuir", porPagina: 8 })]);
  return <><Encabezado titulo="Indicadores de Finanzas" descripcion="Lo pactado, lo cobrado y lo liquidado se registran por separado." /><Indicadores {...ind} />
    <Seccion titulo="Próximas cuotas por cobrar" accion={<Link href="/finanzas/cuotas?estado=por_cobrar">Ver todas</Link>}><TablaCuotas actor={actor} filas={cuotas.filas} conProyecto /></Seccion>
    <Seccion titulo="Cobros por distribuir" accion={<Link href="/finanzas/cobros?situacion=por_distribuir">Ver todos</Link>}><TablaCobros actor={actor} filas={cobros.filas} conProyecto /></Seccion></>;
}
