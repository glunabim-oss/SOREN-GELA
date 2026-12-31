import Link from "next/link";
import { formatearFecha } from "@/dominio/fechas";
import { puede } from "@/modulos/nucleo";
import { cobrosYReparto } from "@/modulos/panorama";
import { uno, Vacio, type Params } from "@/ui/base";
import { Barras } from "@/ui/escena/barras";
import { v } from "@/ui/escena/estilo";
import { exigirSesion } from "@/web/sesion";
export const metadata = { title: "Finanzas" };
const por = (x: number) => Math.round(x * 100), n = (x: number, uno: string, varios = `${uno}s`) => `${x} ${x === 1 ? uno : varios}`;
export default async function Finanzas({ searchParams }: { searchParams: Promise<Params> }) {
  const { actor } = await exigirSesion("finanzas.leer"), d = await cobrosYReparto(actor), cual = uno(await searchParams, "moneda");
  const m = d.monedas.find((x) => x.moneda === cual) ?? d.monedas[0], reparto = d.reparto.find((x) => x.moneda === m?.moneda) ?? d.reparto[0], edita = puede(actor, "finanzas.editar"), liquida = puede(actor, "finanzas.liquidar"), casillas = m ? Math.min(60, m.cobradas + m.pendientes) : 0;
  const { repartir: r } = d;
  if (!m) return <Vacio titulo="Todavía no hay cuotas">Nacen al ganar una oportunidad, o las agregas tú para un proyecto que ya está en marcha.{edita && <> <Link href="/crear/cuota" scroll={false}>Agregar una cuota</Link></>}</Vacio>;
  return <div className="escena">
    <div className="escena-campo cobros">
      {d.monedas.length > 1 && <nav className="segmentos" aria-label="Moneda">{d.monedas.map((x) => <Link key={x.moneda} href={`/finanzas?moneda=${x.moneda}`} aria-current={x.moneda === m.moneda ? "true" : undefined} scroll={false}>{x.moneda}</Link>)}</nav>}
      <div className="duo"><Link href="/finanzas/cobros"><span>Cobrado</span><strong>{m.cobrado}</strong><small>{n(m.cobradas, "cuota pagada", "cuotas pagadas")}</small></Link><Link href="/finanzas/cuotas?estado=por_cobrar"><span>Por cobrar</span><strong>{m.porCobrar}</strong><small>{n(m.pendientes, "cuota pendiente", "cuotas pendientes")}</small></Link></div>
      <div className="tubo" role="img" aria-label={`Cobrado: ${por(m.razon)} por ciento de lo pactado`}><i style={v({ "--p": `${por(m.razon)}%` })}><b>{por(m.razon)} %</b></i></div>
      <div className="fichas" aria-hidden="true">{Array.from({ length: casillas }, (_, i) => <i key={i} data-si={i < Math.round((m.cobradas / (m.cobradas + m.pendientes)) * casillas)} />)}</div>
      <h2>Cuotas pendientes</h2>
      {d.cuotas.length ? <><p className="tenue">El bloque completo es lo pactado con el proyecto. Lo verde, la cuota que falta cobrar.</p>
        <div className="contratos">{d.cuotas.map((q) => <article key={q.id}><Link href={`/finanzas/cuotas?elemento=${q.id}`} className="contrato" style={v({ "--peso": Math.max(0.16, Math.sqrt(q.peso)).toFixed(3), "--parte": `${Math.max(6, por(q.parte))}%` })} aria-label={`Cuota ${q.numero} de ${q.proyecto}, ${por(q.parte)} por ciento de lo pactado`}><i /><span>{por(q.parte)} %</span></Link>
            <b title={`${q.codigo} · ${q.proyecto}`}>{q.proyecto}</b><span className={q.vencida ? "peligro" : undefined}>Cuota {q.numero}{q.vence && `, ${q.vencida ? "venció" : "vence"} ${formatearFecha(q.vence)}`}</span><strong>{q.pendiente}</strong>{edita && <Link href={`/crear/pago?cuota=${q.id}`} scroll={false} aria-label={`Registrar pago de ${q.proyecto}, cuota ${q.numero}`}>Registrar pago</Link>}</article>)}
          {d.mas && <article className="mas"><Link href="/finanzas/cuotas?estado=por_cobrar" className="contrato" style={v({ "--peso": 0.5 })} aria-label="Ver todas las cuotas por cobrar" /><b>{n(d.mas.n, "cuota más", "cuotas más")}</b><strong>{d.mas.monto.join(" y ")}</strong><Link href="/finanzas/cuotas?estado=por_cobrar">Ver todas</Link></article>}</div></>
        : <p className="tenue">No queda nada por cobrar.</p>}
    </div>
    <aside className="escena-lado" aria-label="Reparto interno"><div><h2>Reparto interno</h2><p className="tenue">Lo que corresponde a cada participante{reparto && d.reparto.length > 1 ? `, en ${reparto.moneda}` : ""}</p></div>
      {reparto ? <ul className="reparto">{reparto.partes.map((p) => <li key={p.participanteId}><p><b>{p.participante}</b><span>{(p.razonTotal * 100).toFixed(1).replace(".", ",")} %</span></p><Barras a={p.razonLiquidado} b={p.razonPendiente} /><dl><div><dd>{p.liquidado}</dd><dt>liquidado</dt></div><div><dd>{p.pendiente}</dd><dt>por liquidar</dt></div></dl>{liquida && p.debe && <Link href={`/crear/liquidacion?participante=${p.participanteId}`} scroll={false}>Registrar liquidación</Link>}</li>)}</ul>
        : <p className="tenue">Aún no se reparte ningún cobro. Se reparte desde «Cobros reales», según el acuerdo de cada proyecto.</p>}
      <h2>Cobros a repartir</h2><ul className="cifras"><li><Link href="/finanzas/cobros?situacion=por_distribuir"><b>{r.porDistribuir}</b> Sin distribuir</Link></li><li><Link href="/finanzas/liquidaciones?pendientes=1"><b>{r.porLiquidar}</b> Por liquidar</Link></li><li><Link href="/finanzas/liquidaciones"><b>{r.liquidadas}</b> {r.liquidadas === 1 ? "Liquidado" : "Liquidados"}</Link></li></ul>
    </aside></div>;
}
