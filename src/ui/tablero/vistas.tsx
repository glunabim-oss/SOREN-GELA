"use client";
import Link from "next/link";
import { useState } from "react";
import { etiqueta } from "@/dominio/estados";
import { hoy, sumarDias } from "@/dominio/fechas";
import { Celda, colorOpcion, Contenido, type Abrir, type Cambiar } from "./celdas";
import { claveDe, totales, type Columna, type Fila } from "./tipos";

type Comun = { filas: Fila[]; columnas: Columna[]; hrefDe: (f: Fila) => string | undefined };
const Nombre = ({ f, href, clase }: { f: Fila; href?: string; clase?: string }) => href ? <Link className={clase} href={href} scroll={false} title={f.nombre}>{f.nombre}</Link> : <span className={clase}>{f.nombre}</span>;

/** Una columna por estado. Arrastrar una tarjeta equivale a cambiar su celda; en pantallas táctiles se usa el estado de la tarjeta. */
export function Kanban({ filas, columnas, por, tarjeta, hrefDe, abrir, cambiar }: Comun & { por: Columna; tarjeta: string[]; abrir: Abrir; cambiar: Cambiar }) {
  const [sobre, setSobre] = useState<string | null>(null);
  const datos = tarjeta.map((id) => columnas.find((c) => c.id === id)).filter((c) => !!c);
  const montos = columnas.filter((c) => c.tipo === "dinero" && c.suma);
  return <div className="tb-marco kanban">{(por.opciones ?? []).map((o) => { const l = filas.filter((f) => claveDe(por, f) === o.v);
    return <section key={o.v} aria-label={o.t} data-sobre={sobre === o.v} onDragOver={(e) => { e.preventDefault(); if (sobre !== o.v) setSobre(o.v); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setSobre(null); }}
      onDrop={(e) => { e.preventDefault(); setSobre(null); const f = filas.find((x) => x.id === e.dataTransfer.getData("text/plain")); if (f && claveDe(por, f) !== o.v) cambiar(f, por, o.v); }}>
      <h3 style={{ background: colorOpcion(o) }}>{o.t}<span>{l.length}</span></h3>
      {montos[0] && l.length > 0 && <p className="minimo">{totales(montos[0], l).join(" · ")}</p>}
      {l.map((f) => <article key={f.id} className="tarjeta" draggable={!!por.edita && !f.fija} onDragStart={(e) => { e.dataTransfer.setData("text/plain", f.id); e.dataTransfer.effectAllowed = "move"; }}>
        <Nombre f={f} href={hrefDe(f)} clase="fuerte" />{f.detalle && <span className="minimo">{f.detalle}</span>}
        <dl>{datos.map((c) => (f.celdas[c.id] ?? null) !== null && <div key={c.id}><dt>{c.t}</dt><dd><Contenido col={c} fila={f} /></dd></div>)}</dl>
        <Celda col={por} fila={f} abrir={abrir} cambiar={cambiar} />
      </article>)}
    </section>; })}</div>;
}

const mover = (mes: string, n: number) => { const d = new Date(`${mes}-01T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7); };
export function Mes({ filas, columnas, por, hrefDe }: Comun & { por: Columna }) {
  const [mes, setMes] = useState(() => hoy().slice(0, 7));
  const primero = `${mes}-01`, ultimo = sumarDias(`${mover(mes, 1)}-01`, -1), corrimiento = (new Date(`${primero}T00:00:00Z`).getUTCDay() + 6) % 7;
  const inicio = sumarDias(primero, -corrimiento), dias = Math.ceil((corrimiento + Number(ultimo.slice(8))) / 7) * 7;
  const estado = columnas.find((c) => c.tipo === "estado"), sin = filas.filter((f) => !f.celdas[por.id]).length;
  const nombre = new Intl.DateTimeFormat("es-CL", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${primero}T00:00:00Z`));
  const Evento = ({ f }: { f: Fila }) => { const v = estado && claveDe(estado, f); return <span className="evento" style={{ borderColor: v ? colorOpcion(estado.opciones?.find((o) => o.v === v) ?? { v, t: "" }) : undefined }} data-cerrada={f.cerrada}><Nombre f={f} href={hrefDe(f)} />{v && <span className="oculto"> ({etiqueta(v)})</span>}</span>; };
  const delMes = filas.filter((f) => String(f.celdas[por.id] ?? "").startsWith(mes)).sort((a, b) => String(a.celdas[por.id]).localeCompare(String(b.celdas[por.id])));
  return <div className="tb-marco"><div className="acciones tb-mes"><button type="button" className="boton chico" onClick={() => setMes(mover(mes, -1))} aria-label="Mes anterior">‹</button><h3 aria-live="polite">{nombre}</h3><button type="button" className="boton chico" onClick={() => setMes(mover(mes, 1))} aria-label="Mes siguiente">›</button><button type="button" className="boton chico" onClick={() => setMes(hoy().slice(0, 7))}>Hoy</button><span className="minimo">Según «{por.t}»{sin > 0 && `. ${sin} sin fecha`}</span></div>
    <div className="calendario">{["lun", "mar", "mié", "jue", "vie", "sáb", "dom"].map((d) => <div className="cab" key={d}>{d}</div>)}{Array.from({ length: dias }, (_, i) => { const d = sumarDias(inicio, i), l = filas.filter((f) => f.celdas[por.id] === d); return <div key={d} className={`dia ${d.startsWith(mes) ? "" : "fuera"} ${d === hoy() ? "hoy" : ""}`}><time dateTime={d}>{Number(d.slice(8))}</time>{l.map((f) => <Evento key={f.id} f={f} />)}</div>; })}</div>
    <ul className="lista agenda-movil">{delMes.length ? delMes.map((f) => <li key={f.id}><div className="fila"><Evento f={f} /><Contenido col={por} fila={f} /></div></li>) : <li className="tenue">Sin fechas en este mes.</li>}</ul></div>;
}
