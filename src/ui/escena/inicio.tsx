import Link from "next/link";
import type { ReactNode } from "react";
import { formatearFecha } from "@/dominio/fechas";
import type { Edificio } from "@/modulos/panorama";
import { FIGURA } from "./index";
import type { Area } from "./pisos";
import { v } from "./estilo";

const n = (x: number, uno: string, varios = `${uno}s`) => `${x} ${x === 1 ? uno : varios}`;
interface Aviso { area: Area; ruta: string; img: string; t: string; d: string }
/** Lo que pide atención hoy, de lo más urgente a lo que solo conviene saber. */
function avisos({ comercial: c, operaciones: o, finanzas: f, direccion: d, tareas }: Edificio): Aviso[] {
  const l: (Aviso | false | undefined)[] = [
    f && f.vencidas > 0 && { area: "finanzas", ruta: "/finanzas/cuotas?estado=vencida", img: FIGURA.monedas, t: `${f.vencido.join(" y ")} vencidos`, d: `${n(f.vencidas, "cuota")} sin cobrar a tiempo` },
    d && d.pendientes > 0 && d.resuelve && { area: "direccion", ruta: "/direccion/aprobaciones", img: FIGURA.torre, t: n(d.pendientes, "propuesta por aprobar", "propuestas por aprobar"), d: "Esperan una respuesta de Dirección" },
    d && d.vencidas > 0 && { area: "direccion", ruta: "/direccion/tareas", img: FIGURA.obra, t: n(d.vencidas, "tarea general vencida", "tareas generales vencidas"), d: `Desde el ${formatearFecha(d.desde)}` },
    o && o.atrasados > 0 && { area: "operaciones", ruta: "/operaciones?filtro=atraso", img: FIGURA.obra, t: n(o.atrasados, "proyecto con atraso", "proyectos con atraso"), d: "Vencidos o con tareas atrasadas" },
    c && c.atrasados > 0 && { area: "comercial", ruta: "/comercial?filtro=atrasadas", img: FIGURA.torre, t: n(c.atrasados, "seguimiento atrasado", "seguimientos atrasados"), d: "Hay clientes esperando noticias" },
    f && !f.vencidas && f.porCobrar.length > 0 && { area: "finanzas", ruta: "/finanzas", img: FIGURA.monedas, t: `${f.porCobrar.join(" y ")} por cobrar`, d: f.proximo.length ? `${f.proximo.join(" y ")} en los próximos 30 días` : "Nada vence en los próximos 30 días" },
    f && f.porLiquidar.length > 0 && { area: "finanzas", ruta: "/finanzas/liquidaciones?pendientes=1", img: FIGURA.monedas, t: `${f.porLiquidar.join(" y ")} por liquidar`, d: "Ya distribuido entre los participantes" },
    tareas.abiertas > 0 && { area: "operaciones", ruta: "/mi-trabajo", img: FIGURA.obra, t: tareas.atrasadas ? n(tareas.atrasadas, "tarea tuya atrasada", "tareas tuyas atrasadas") : n(tareas.abiertas, "tarea tuya abierta", "tareas tuyas abiertas"), d: tareas.atrasadas ? `De ${n(tareas.abiertas, "abierta")} a tu nombre` : "Ninguna está atrasada" },
  ];
  return l.filter((x): x is Aviso => !!x).slice(0, 4);
}
function rotulos({ comercial: c, operaciones: o, finanzas: f, direccion: d }: Edificio): { area: Area; texto: string; b: string; t: string; d: string; mal?: boolean }[] {
  return [
    ...(d ? [{ area: "direccion" as const, texto: "Dirección", b: n(d.generales, "tarea"), t: "en gestión", d: d.vencidas ? n(d.vencidas, "vencida") : d.pendientes ? n(d.pendientes, "aprobación pendiente", "aprobaciones pendientes") : "Todo al día", mal: d.vencidas > 0 }] : []),
    ...(f ? [{ area: "finanzas" as const, texto: "Finanzas", b: f.cobrado.join(" y ") || "Nada", t: f.cobrado.length ? "cobrados" : "cobrado todavía", d: f.porCobrar.length ? `${f.porCobrar.join(" y ")} por cobrar` : "Nada por cobrar" }] : []),
    ...(o ? [{ area: "operaciones" as const, texto: "Operaciones", b: n(o.enObra, "proyecto"), t: "en desarrollo", d: o.atrasados ? `${o.atrasados} con atraso` : `${n(o.terminados, "terminado")}${o.congelados ? `, ${n(o.congelados, "congelado")}` : ""}`, mal: o.atrasados > 0 }] : []),
    ...(c ? [{ area: "comercial" as const, texto: "Comercial", b: c.neto.join(" y ") || n(c.abiertas, "oportunidad", "oportunidades"), t: c.neto.length ? `en ${n(c.abiertas, "oportunidad", "oportunidades")}` : c.abiertas === 1 ? "abierta" : "abiertas", d: c.porCerrar ? `${c.porCerrar} por cerrar` : "Ninguna en pre-cierre" }] : []),
  ];
}
/** La entrada: a la izquierda lo de hoy, a la derecha cada piso. El edificio lo dibuja el marco, porque es también el menú. */
export function Inicio({ datos, fecha, saludo }: { datos: Edificio; fecha: string; saludo: ReactNode }) {
  const l = avisos(datos), r = rotulos(datos);
  return <div className="inicio" style={v({ "--pisos": r.length })}>
    <section className="hoy" aria-label="Lo de hoy"><p>{fecha}</p><h1>{saludo}</h1>
      {l.length ? <ul>{l.map((x) => <li key={x.t}><Link href={x.ruta} data-area={x.area}><img src={x.img} alt="" /><b>{x.t}</b><span>{x.d}</span></Link></li>)}</ul> : <p className="hoy-libre">No hay nada atrasado. Buen momento para avanzar.</p>}</section>
    <div className="rotulos">{r.map((x, i) => <Link key={x.area} href={`/${x.area}`} className="rotulo" data-area={x.area} data-k={x.area} style={v({ "--i": i })} tabIndex={-1} aria-hidden="true"><h2>{x.texto}</h2><p><b>{x.b}</b> {x.t}</p><p className={x.mal ? "peligro" : undefined}>{x.d}</p></Link>)}</div>
  </div>;
}
