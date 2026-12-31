import Form from "next/form";
import Link from "next/link";
import { z } from "zod";
import { formatear } from "@/dominio/dinero";
import { hoy } from "@/dominio/fechas";
import { flujoCaja } from "@/modulos/finanzas";
import { Encabezado, entero, Fecha, Paginacion, Seccion, Tabla, uno, Vacio, type Params } from "@/ui/base";
import { exigirSesion } from "@/web/sesion";
export const metadata = { title: "Flujo de caja" };
const ORIGEN: Record<string, string> = { cobro: "Cobro", liquidacion: "Liquidación", gasto: "Gasto" };
export default async function Caja({ searchParams }: { searchParams: Promise<Params> }) {
  const { actor } = await exigirSesion("finanzas.leer");
  const p = await searchParams;
  const fecha = (k: string, d: string) => { const v = uno(p, k); return v && z.iso.date().safeParse(v).success ? v : d; };
  const desde = fecha("desde", `${hoy().slice(0, 4)}-01-01`), hasta = fecha("hasta", hoy()), origen = uno(p, "origen");
  const { movimientos, totales } = await flujoCaja(actor, { desde, hasta, origen: origen && origen in ORIGEN ? origen : undefined, pagina: entero(p) });
  return <><Encabezado titulo="Flujo de caja" descripcion="Se arma solo con cobros, liquidaciones y gastos ya efectuados. No se digita aparte ni incluye cuotas previstas." />
    <Form action="/finanzas/caja" className="filtros"><label className="campo"><span className="rotulo">Desde</span><input type="date" name="desde" defaultValue={desde} /></label><label className="campo"><span className="rotulo">Hasta</span><input type="date" name="hasta" defaultValue={hasta} /></label><label className="campo"><span className="rotulo">Origen</span><select name="origen" defaultValue={origen ?? ""}><option value="">Todos</option>{Object.entries(ORIGEN).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label><button className="boton">Ver período</button></Form>
    <Seccion titulo="Totales del período" nota="Una fila por moneda, sin conversiones."><Tabla filas={totales.map((t) => ({ ...t, id: t.moneda }))} vacio={<Vacio titulo="Sin movimientos efectivos en este período" />} columnas={[{ t: "Moneda", v: (t) => <span className="fuerte">{t.moneda}</span> }, { t: "Ingresos", num: true, v: (t) => formatear(t.ingresos, t.moneda) }, { t: "Egresos", num: true, v: (t) => formatear(t.egresos, t.moneda) }, { t: "Diferencia", num: true, v: (t) => <b className="fuerte">{formatear(t.neto, t.moneda)}</b> }]} /></Seccion>
    {movimientos.total > 0 && <Seccion titulo="Movimientos"><Tabla filas={movimientos.filas} vacio={null} columnas={[{ t: "Movimiento", v: (m) => <><span className="fuerte">{m.detalle}</span><div className="minimo">{ORIGEN[m.origen]} · {m.referencia}{m.codigo && <> · <Link href={`/proyectos/${m.proyecto_id}/finanzas`}>{m.codigo}</Link></>}</div></> }, { t: "Fecha", v: (m) => <Fecha v={m.fecha} /> }, { t: "Importe", num: true, v: (m) => formatear(m.importe, m.moneda) }]} /></Seccion>}
    <Paginacion p={movimientos} ruta="/finanzas/caja" params={p} /></>;
}
