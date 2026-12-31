import Link from "next/link";
import type { Flujo as Datos, Nodo } from "@/modulos/panorama";
import { v } from "./estilo";

const NODOS: Record<Nodo, { t: string; ruta: string; col: number }> = {
  propuesta: { t: "En propuesta", ruta: "/comercial", col: 0 }, ganado: { t: "Ganado", ruta: "/comercial/oportunidades?estado=ganada", col: 0 }, directo: { t: "Sin propuesta", ruta: "/finanzas/cuotas", col: 0 }, perdido: { t: "Perdido", ruta: "/comercial/oportunidades?estado=perdida", col: 0 },
  cuotas: { t: "En cuotas", ruta: "/finanzas/cuotas", col: 1 }, sin_cuota: { t: "Sin cuota", ruta: "/comercial/oportunidades?estado=ganada", col: 1 },
  cobrado: { t: "Cobrado", ruta: "/finanzas/cobros", col: 2 }, por_cobrar: { t: "Por cobrar", ruta: "/finanzas/cuotas?estado=por_cobrar", col: 2 },
  liquidado: { t: "Liquidado", ruta: "/direccion/liquidaciones", col: 3 }, por_liquidar: { t: "Por liquidar", ruta: "/finanzas/liquidaciones?pendientes=1", col: 3 }, sin_repartir: { t: "Sin repartir", ruta: "/finanzas/cobros?situacion=por_distribuir", col: 3 },
};
const PASOS: [Nodo, Nodo[]][] = [["ganado", ["cuotas", "sin_cuota"]], ["directo", ["cuotas"]], ["cuotas", ["cobrado", "por_cobrar"]], ["cobrado", ["liquidado", "por_liquidar", "sin_repartir"]]];
const ORDEN = Object.keys(NODOS) as Nodo[], ALTO = 300, MIN = 52, AIRE = 14;

/** El recorrido del dinero: el grosor es el monto. En pantallas angostas queda como lista con barras. */
export function Flujo({ d }: { d: Datos }) {
  const hay = ORDEN.filter((k) => d.nodos[k]), val = (k: Nodo) => d.nodos[k]?.valor ?? 0, primera = hay.filter((k) => NODOS[k].col === 0);
  const escala = (ALTO - AIRE * primera.length) / Math.max(1, ...[0, 1, 2, 3].map((c) => hay.filter((k) => NODOS[k].col === c).reduce((s, k) => s + val(k), 0)));
  const lugar = new Map<Nodo, { y: number; h: number }>(), alto = (k: Nodo) => Math.max(4, val(k) * escala);
  for (const c of [0, 1, 2, 3]) { let y = c && lugar.get("ganado") ? lugar.get("ganado")!.y : 0; for (const k of hay.filter((x) => NODOS[x].col === c)) { lugar.set(k, { y, h: alto(k) }); y += Math.max(alto(k), MIN) + AIRE; } }
  const total = Math.max(...[...lugar.values()].map((x) => x.y + Math.max(x.h, MIN)));
  // Cada franja sale de su etapa en el orden en que llegan las siguientes; lo que entra a «En cuotas» se apila.
  const entra = new Map<Nodo, number>(), franjas = PASOS.flatMap(([a, l]) => { const o = lugar.get(a); if (!o) return []; const van = l.filter((x) => lugar.has(x)), peso = (x: Nodo) => (x === "cuotas" ? (a === "directo" ? alto(a) : Math.max(0, alto(x) - (lugar.has("directo") ? alto("directo") : 0))) : alto(x)), k = Math.min(1, o.h / Math.max(1, van.reduce((s, x) => s + peso(x), 0))); let y = o.y;
    return van.flatMap((x) => { const f = lugar.get(x)!, h1 = peso(x), h0 = h1 * k, y1 = f.y + (entra.get(x) ?? 0), x0 = NODOS[a].col * 250 + 11, x1 = NODOS[x].col * 250, p = (x0 + x1) / 2, r = { a, x, d: `M${x0} ${y}C${p} ${y} ${p} ${y1} ${x1} ${y1}V${y1 + h1}C${p} ${y1 + h1} ${p} ${y + h0} ${x0} ${y + h0}Z`, c: `M${x0} ${y + h0 / 2}C${p} ${y + h0 / 2} ${p} ${y1 + h1 / 2} ${x1} ${y1 + h1 / 2}` }; y += h0; entra.set(x, (entra.get(x) ?? 0) + h1); return h1 > 0 ? [r] : []; }); });
  return <figure className="flujo" style={v({ "--alto": `${Math.round(total)}px` })}>
    <figcaption className="oculto">Recorrido del dinero en {d.moneda}, en neto</figcaption>
    <svg viewBox={`0 0 1000 ${total.toFixed(0)}`} preserveAspectRatio="none" aria-hidden="true"><defs>{franjas.map((f) => <linearGradient key={f.a + f.x} id={`f-${f.a}-${f.x}`}><stop className="desde" data-n={f.a} /><stop className="hasta" data-n={f.x} offset="1" /></linearGradient>)}</defs>
      {franjas.map((f) => <g key={f.a + f.x}><path d={f.d} fill={`url(#f-${f.a}-${f.x})`} /><path className="corre" data-n={f.x} d={f.c} /></g>)}</svg>
    <ul>{hay.map((k) => { const { y, h } = lugar.get(k)!; return <li key={k} data-n={k} style={v({ "--x": `${NODOS[k].col * 25}%`, "--y": `${y.toFixed(1)}px`, "--h": `${h.toFixed(1)}px`, "--p": `${(val(k) * 100).toFixed(1)}%` })}><Link href={NODOS[k].ruta}><i /><span>{NODOS[k].t}</span> <b>{d.nodos[k]!.texto}</b></Link></li>; })}</ul>
  </figure>;
}
