import Link from "next/link";
import { listarAlertas } from "@/modulos/direccion";
import { puede } from "@/modulos/nucleo";
import { cobrosYReparto, flujoDelDinero, paneles } from "@/modulos/panorama";
import { Barras } from "@/ui/escena/barras";
import { v } from "@/ui/escena/estilo";
import { Flujo } from "@/ui/escena/flujo";
import { exigirSesion } from "@/web/sesion";
export const metadata = { title: "Dirección" };
const CABEN = 48;
/** Un cubo por oportunidad. Con muchas, cada cubo representa a varias y la proporción se mantiene. */
function cubos(l: { q: string; n: number }[]) { const total = l.reduce((s, x) => s + x.n, 0), k = Math.max(1, total / CABEN); return l.flatMap((x) => Array.from({ length: Math.round(x.n / k) || (x.n ? 1 : 0) }, () => x.q)); }
export default async function Direccion() {
  const { actor } = await exigirSesion("direccion.leer"), dinero = puede(actor, "finanzas.leer");
  const [p, alertas, flujo, fin] = await Promise.all([paneles(actor), listarAlertas(actor, 8), dinero && puede(actor, "comercial.leer") ? flujoDelDinero(actor) : null, dinero ? cobrosYReparto(actor, 0) : null]);
  const c = p.comercial, o = p.operaciones, mayor = Math.max(1, ...o.fases.map((f) => f.n)), m = fin?.monedas[0], r = fin?.reparto[0], sin = flujo?.nodos.sin_cuota;
  return <div className="escena">
    <div className="escena-campo panorama">
      {flujo ? <><Flujo d={flujo} /><p className="menor tenue">En {flujo.moneda} y en neto, sin impuesto: así todas las etapas se comparan entre sí.{flujo.otras.map((x) => ` En ${x.moneda}: ${x.cobrado} cobrados y ${x.porCobrar} por cobrar.`)}</p></> : dinero && <p className="tenue">El recorrido del dinero aparecerá con la primera propuesta que tenga monto.</p>}
      <div className="cuatro">
        {c && <section data-area="comercial"><h2><Link href="/comercial/panel">Comercial</Link></h2><p className="cif"><span><b>{c.ganadas}</b> {c.ganadas === 1 ? "ganada" : "ganadas"}</span> <span><b>{c.perdidas}</b> {c.perdidas === 1 ? "perdida" : "perdidas"}</span> <span><b>{c.abiertas}</b> en propuesta</span></p><div className="cubos" aria-hidden="true">{cubos([{ q: "ganada", n: c.ganadas }, { q: "abierta", n: c.abiertas }, { q: "perdida", n: c.perdidas }]).map((q, i) => <svg key={i} data-q={q} viewBox="0 0 20 23"><path className="t" d="M10 0 20 5.700 10 11.400 0 5.700z" /><path className="i" d="M0 5.700 10 11.400V23L0 17.200z" /><path className="d" d="M20 5.700 10 11.400V23l10-5.800z" /></svg>)}</div></section>}
        <section data-area="operaciones"><h2><Link href="/operaciones">Operaciones</Link></h2><p className="cif"><span><b>{o.enObra}</b> en desarrollo</span> <span><b>{o.terminados}</b> {o.terminados === 1 ? "terminado" : "terminados"}</span></p>{o.fases.length > 0 && <ul className="por-fase">{o.fases.map((f) => <li key={f.nombre}><span>{f.nombre}</span><i style={v({ "--p": `${(f.n / mayor) * 100}%` })} /><b>{f.n}</b></li>)}</ul>}</section>
        {fin && m && <section data-area="finanzas"><h2><Link href="/finanzas">Finanzas, clientes</Link></h2><p className="cif"><span><b>{m.cobradas}</b> {m.cobradas === 1 ? "pagada" : "pagadas"}</span> <span><b>{m.pendientes}</b> {m.pendientes === 1 ? "pendiente" : "pendientes"}</span></p><div className="fichas" aria-hidden="true">{cubos([{ q: "si", n: m.cobradas }, { q: "no", n: m.pendientes }]).map((q, i) => <i key={i} data-si={q === "si"} />)}</div></section>}
        {fin && <section data-area="finanzas"><h2><Link href="/direccion/liquidaciones">Finanzas, interno</Link></h2><p className="cif"><span><b>{fin.repartir.porLiquidar}</b> por liquidar</span> <span><b>{fin.repartir.liquidadas}</b> {fin.repartir.liquidadas === 1 ? "liquidada" : "liquidadas"}</span></p>{r && <ul className="reparto corto">{r.partes.slice(0, 5).map((x) => <li key={x.participanteId}><p><b>{x.participante}</b><span>{x.liquidado}</span></p><Barras a={x.razonLiquidado} b={x.razonPendiente} /></li>)}</ul>}{fin.repartir.porDistribuir > 0 && <p className="menor"><Link href="/finanzas/cobros?situacion=por_distribuir">{fin.repartir.porDistribuir === 1 ? "1 cobro sin distribuir" : `${fin.repartir.porDistribuir} cobros sin distribuir`}</Link></p>}</section>}
      </div>
    </div>
    <aside className="escena-lado" aria-label="Lo que no cuadra"><div><h2>Lo que no cuadra</h2><p className="tenue">Sale de cruzar los registros de las cuatro áreas</p></div>
      {alertas.length || sin ? <ul className="hallazgos">{sin && <li><Link href="/comercial/oportunidades?estado=ganada" data-area="finanzas"><b>{sin.texto} ganados sin cuota</b><span>Neto ganado que todavía no está en Pagos de clientes</span></Link></li>}{alertas.map((x) => <li key={x.id}><Link href={x.enlace} data-gravedad={x.gravedad}><b>{x.mensaje}</b></Link></li>)}</ul> : <p>Todo cuadra. No hay alertas vigentes.</p>}
      {c && <p className="menor tenue">No se informa rentabilidad: exige costos completos por proyecto, que todavía no se registran.</p>}</aside></div>;
}
