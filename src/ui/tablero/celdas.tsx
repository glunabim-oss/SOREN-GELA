"use client";
import Link from "next/link";
import { memo, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { hoy } from "@/dominio/fechas";
import { colorDe, colorEstable } from "@/ui/colores";
import { avance, enlace, opcionesDe, persona, textoDe, type Columna, type Fila, type Opcion } from "./tipos";

export const colorOpcion = (o: Opcion) => o.c ?? colorDe(o.v);
const iniciales = (n: string) => n.split(/\s+/).filter((x) => /^\p{L}/u.test(x)).slice(0, 2).map((x) => x[0]!.toUpperCase()).join("");
export const Avatar = ({ p }: { p: { id: string; t: string } }) => <span className="avatar" style={{ background: colorEstable(p.id) }} aria-hidden="true">{iniciales(p.t)}</span>;

/** Capa sobre la página, anclada a un control. Se cierra con Escape o al pulsar fuera. */
export function Flotante({ ancla, etiqueta, cerrar, children }: { ancla: DOMRect; etiqueta: string; cerrar: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const n = ref.current!;
    n.showPopover();
    n.style.left = `${Math.max(8, Math.min(ancla.left, innerWidth - n.offsetWidth - 8))}px`;
    n.style.top = `${ancla.bottom + 4 + n.offsetHeight > innerHeight ? Math.max(8, ancla.top - n.offsetHeight - 4) : ancla.bottom + 4}px`;
    (n.querySelector<HTMLElement>("[aria-pressed=true]") ?? n.querySelector<HTMLElement>("input, button, select"))?.focus();
    return () => { if (n.matches(":popover-open")) n.hidePopover(); };
  }, [ancla]);
  const flechas = (e: KeyboardEvent) => {
    if ((e.key !== "ArrowDown" && e.key !== "ArrowUp") || !(e.target instanceof HTMLButtonElement)) return;
    const l = [...ref.current!.querySelectorAll<HTMLElement>("button")], i = l.indexOf(e.target);
    e.preventDefault(); l[(i + (e.key === "ArrowDown" ? 1 : l.length - 1)) % l.length]?.focus();
  };
  return <div ref={ref} popover="auto" className="flotante" role="dialog" aria-label={etiqueta} onToggle={(e) => e.newState === "closed" && cerrar()} onKeyDown={flechas}>{children}</div>;
}
export function ListaOpciones({ col, fila, elegir }: { col: Columna; fila?: Fila; elegir: (v: string | null) => void }) {
  const [q, setQ] = useState("");
  const actual = fila ? (persona(fila.celdas[col.id] ?? null)?.id ?? fila.celdas[col.id] ?? null) : undefined;
  const lista = opcionesDe(col, fila).filter((o) => !o.fuera);
  const visibles = lista.filter((o) => o.t.toLowerCase().includes(q.toLowerCase()));
  return <div className="flo-lista" data-tipo={col.tipo}>
    {lista.length > 8 && <input type="search" placeholder="Buscar" aria-label="Buscar en la lista" value={q} onChange={(e) => setQ(e.target.value)} />}
    {visibles.map((o) => <button key={o.v} type="button" aria-pressed={o.v === actual} onClick={() => elegir(o.v)} style={col.tipo === "estado" ? { background: colorOpcion(o) } : undefined}>{col.tipo === "persona" && <Avatar p={{ id: o.v, t: o.t }} />}{o.t}</button>)}
    {!visibles.length && <p className="minimo">Sin coincidencias.</p>}
    {col.vaciable && actual !== null && <button type="button" className="quitar" onClick={() => elegir(null)}>{col.tipo === "persona" ? "Dejar sin asignar" : "Dejar en blanco"}</button>}
    {fila && col.tipo === "estado" && !col.propia && <p className="minimo">{col.nota ?? "Solo aparecen los cambios permitidos desde el estado actual."}</p>}
  </div>;
}

export function Contenido({ col, fila }: { col: Columna; fila: Fila }) {
  const v = fila.celdas[col.id] ?? null, t = textoDe(col, fila);
  if (col.tipo === "estado") return v ? <span className="tb-estado" style={{ background: colorOpcion(opcionesDe(col, fila).find((o) => o.v === v) ?? { v: String(v), t }) }}>{t}</span> : <span className="tb-estado hueco" />;
  if (col.tipo === "si") return <span className="tb-si" data-si={!!v}>{v ? "✓" : ""}<span className="oculto">{t}</span></span>;
  if (v === null) return <span className="oculto">Vacío</span>;
  if (col.tipo === "opcion") return <span className="tb-opcion">{t}</span>;
  if (col.tipo === "persona") return <span className="tb-persona"><Avatar p={persona(v)!} /><span>{t}</span></span>;
  if (col.tipo === "fecha") { const tarde = col.vence && !fila.cerrada && String(v) < hoy(); return <span className={tarde ? "peligro fuerte" : ""}>{t}{tarde && <span className="oculto"> (vencida)</span>}</span>; }
  if (col.tipo === "avance") { const a = avance(v)!; return a.de ? <span className="tb-avance"><i style={{ "--v": `${Math.round((a.n / a.de) * 100)}%` } as React.CSSProperties} aria-hidden="true" /><span>{t}</span></span> : <span className="minimo">{t}</span>; }
  if (col.tipo === "enlace") { const l = enlace(v)!; return /^https?:/.test(l.href) ? <a href={l.href} target="_blank" rel="noreferrer" title={l.href}>{l.t}</a> : <Link href={l.href}>{l.t}</Link>; }
  return <span title={t.length > 24 ? t : undefined}>{t}</span>;
}

/** Entrada de texto o fecha dentro de la celda: Intro guarda, Escape descarta. */
export function Entrada({ tipo, valor, modo, etiqueta, guardar, cerrar }: { tipo: "texto" | "fecha"; valor: string; modo?: "decimal" | "url"; etiqueta: string; guardar: (v: string | null) => void; cerrar: () => void }) {
  const ref = useRef<HTMLInputElement>(null), listo = useRef(false);
  useEffect(() => { ref.current?.focus(); if (tipo === "texto") ref.current?.select(); }, [tipo]);
  const fin = (guarda: boolean) => {
    if (listo.current) return;
    listo.current = true;
    const v = ref.current!.value.trim();
    if (guarda && v !== valor && !ref.current!.validity.badInput) guardar(v || null);
    cerrar();
  };
  return <input ref={ref} className="tb-entrada" type={tipo === "fecha" ? "date" : "text"} inputMode={modo} defaultValue={valor} aria-label={etiqueta} onBlur={() => fin(true)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); fin(true); } if (e.key === "Escape") { e.stopPropagation(); fin(false); } }} />;
}

export const Lapiz = () => <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M11.300 1.800a1.500 1.500 0 0 1 2.100 0l.8.8a1.500 1.500 0 0 1 0 2.100L5.500 13.400l-3.700.8.800-3.700z" /></svg>;
export type Abrir = (fila: Fila, col: Columna, ancla: DOMRect) => void;
export type Cambiar = (fila: Fila, col: Columna, v: string | null) => void;
const PERMITE = (c: Columna, f: Fila) => !!c.edita && (!f.fija || !!c.propia) && (!["estado", "opcion", "persona"].includes(c.tipo) || (!!c.vaciable && !!f.celdas[c.id]) || opcionesDe(c, f).some((o) => !o.fuera && o.v !== f.celdas[c.id]));
/** El valor tal como lo escribiría una persona: 1234.5 → "1234,5". */
const paraEscribir = (c: Columna, f: Fila) => { const v = f.celdas[c.id] ?? null; return c.tipo === "enlace" ? (enlace(v)?.href ?? "") : c.tipo === "numero" ? String(v ?? "").replace(".", ",") : String(v ?? ""); };
export const Celda = memo(function Celda({ col, fila, abrir, cambiar }: { col: Columna; fila: Fila; abrir: Abrir; cambiar: Cambiar }) {
  const [edita, setEdita] = useState(false);
  const boton = useRef<HTMLButtonElement>(null), volver = useRef(false);
  useEffect(() => { if (!edita && volver.current) { volver.current = false; if (document.activeElement === document.body) boton.current?.focus(); } }, [edita]);
  if (edita) return <Entrada tipo={col.tipo === "fecha" ? "fecha" : "texto"} valor={paraEscribir(col, fila)} modo={col.tipo === "numero" ? "decimal" : col.tipo === "enlace" ? "url" : undefined} etiqueta={`${col.t} de ${fila.nombre}`} guardar={(v) => cambiar(fila, col, v)} cerrar={() => { volver.current = true; setEdita(false); }} />;
  if (!PERMITE(col, fila)) return <span className="celda" data-tipo={col.tipo} title={fila.fija ?? (col.nota && col.tipo === "estado" ? col.nota : undefined)}><Contenido col={col} fila={fila} /></span>;
  if (col.tipo === "enlace" && enlace(fila.celdas[col.id] ?? null)) return <span className="celda" data-tipo="enlace"><Contenido col={col} fila={fila} /><button ref={boton} type="button" className="tb-lapiz" aria-label={`Cambiar ${col.t} de ${fila.nombre}`} onClick={() => setEdita(true)}><Lapiz /></button></span>;
  return <button ref={boton} type="button" className="celda" data-tipo={col.tipo} aria-label={`${col.t} de ${fila.nombre}: ${textoDe(col, fila) || "vacío"}. Editar`} onClick={(e) => {
    if (col.tipo === "si") cambiar(fila, col, fila.celdas[col.id] ? "no" : "si");
    else if (col.pide?.["*"]) cambiar(fila, col, null);
    else if (["texto", "fecha", "numero", "enlace"].includes(col.tipo)) setEdita(true);
    else abrir(fila, col, e.currentTarget.getBoundingClientRect());
  }}><Contenido col={col} fila={fila} /></button>;
});
