import Link from "next/link";
import { formatear } from "@/dominio/dinero";
import { liquidacionesPorProyecto } from "@/modulos/panorama";
import { puede } from "@/modulos/nucleo";
import { Encabezado, Estado, Vacio } from "@/ui/base";
import { exigirSesion } from "@/web/sesion";
export const metadata = { title: "Liquidaciones por proyecto" };
export default async function LiquidacionesPorProyecto() {
  const { actor } = await exigirSesion("finanzas.leer"), l = await liquidacionesPorProyecto(actor), liquida = puede(actor, "finanzas.liquidar"), debe = (x: { corresponde: string; liquidado: string }) => Number(x.corresponde) > Number(x.liquidado);
  return <><Encabezado titulo="Liquidaciones por proyecto" descripcion="Lo pactado y cobrado incluye impuesto. El reparto se calcula sobre el neto cobrado, según el acuerdo de cada proyecto." />
    {l.length ? <div className="liquidaciones">{l.map((x) => <article key={x.proyecto_id + x.moneda}>
      <header><h2><Link href={`/proyectos/${x.proyecto_id}/finanzas`}>{x.proyecto}</Link></h2><p><span className="tenue">{x.codigo} · {x.moneda}</span><Estado v={x.estado} /></p></header>
      <dl><div><dt>Pactado</dt><dd>{formatear(x.pactado, x.moneda)}</dd></div><div><dt>Cobrado</dt><dd>{formatear(x.cobrado, x.moneda)}</dd></div><div><dt>Repartido</dt><dd>{formatear(x.corresponde, x.moneda)}</dd></div><div><dt>Liquidado</dt><dd>{formatear(x.liquidado, x.moneda)}</dd></div></dl>
      {x.partes.length ? <table><thead><tr><th scope="col">Participante</th><th scope="col">Le corresponde</th><th scope="col">Liquidado</th><th scope="col"><span className="oculto">Situación</span></th></tr></thead><tbody>{x.partes.map((p) => <tr key={p.participante_id}><th scope="row">{p.participante}</th><td>{formatear(p.corresponde, x.moneda)}</td><td>{formatear(p.liquidado, x.moneda)}</td><td>{!debe(p) ? <Estado v="liquidado" texto="Al día" /> : liquida ? <Link href={`/crear/liquidacion?participante=${p.participante_id}`} scroll={false}>Registrar pago</Link> : <Estado v="por_liquidar" texto="Por liquidar" />}</td></tr>)}</tbody></table> : <p className="menor tenue">{Number(x.cobrado) > 0 ? "Lo cobrado todavía no se distribuye." : "Se reparte cuando llegue el primer cobro."}</p>}
    </article>)}</div> : <Vacio titulo="Todavía no hay cuotas ni repartos">Cada proyecto aparecerá aquí cuando tenga su primera cuota.</Vacio>}</>;
}
