"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { memo, useCallback, useDeferredValue, useEffect, useMemo, useOptimistic, useRef, useState, useTransition, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { leerEnlace } from "@/dominio/columnas";
import { leerNumeroLocal } from "@/dominio/dinero";
import { formatearFecha } from "@/dominio/fechas";
import { type ContenidoVista, filtroPerdido, firmaVista } from "@/dominio/vistas";
import type { Destino } from "@/modulos/tableros";
import type { Vista } from "@/modulos/vistas";
import { Campo, DialogoAbierto, Formulario, useAvisar, sinRespuesta } from "@/ui/cliente";
import { colorEstable } from "@/ui/colores";
import { archivarColumna, moverColumna } from "@/web/acciones/columnas";
import { agregarFila, editarCelda, editarCeldaCon, editarVarias, editarVariasCon } from "@/web/acciones/tableros";
import type { Resultado } from "@/web/ejecutar";
import { Avatar, Celda, colorOpcion, Entrada, Flotante, Lapiz, ListaOpciones, type Abrir, type Cambiar } from "./celdas";
import { avance, claveDe, comparar, opcionesDe, sumaNumeros, textoDe, textoNumero, totales, type Columna, type DatosTablero, type Fila, type Grupo, type Pedido, type Valor } from "./tipos";
import { MenuVistas } from "./guardadas";
import { DialogoColumna } from "./propias";
import { Kanban, Mes } from "./vistas";

const FILTRABLES = new Set(["estado", "opcion", "persona", "enlace", "si"]);
const seFiltra = (c: Columna) => FILTRABLES.has(c.tipo) && !(c.propia && c.tipo === "enlace");
const ANCHO: Record<Columna["tipo"], number> = { texto: 170, estado: 150, opcion: 130, persona: 160, fecha: 130, dinero: 150, numero: 110, avance: 160, enlace: 160, si: 90 };
interface Preferencias { ocultas?: string[]; orden?: { col: string; desc: boolean } | null; agrupar?: string; plegados?: string[] }
type Capa = { que: "persona" | "filtrar" | "ordenar" | "ocultar" | "agrupar"; ancla: DOMRect } | { que: "celda"; ancla: DOMRect; fila: Fila; col: Columna } | { que: "lote" | "columna"; ancla: DOMRect; col: Columna };
const normal = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

function valorNuevo(col: Columna, fila: Fila | undefined, v: string | null): Valor {
  if (v === null) return null;
  if (col.tipo === "si") return v === "si";
  if (col.tipo === "numero") try { return Number(leerNumeroLocal(v)); } catch { return fila?.celdas[col.id] ?? null; }
  if (col.tipo === "enlace") { const u = leerEnlace(v); return u ? { t: v, href: u } : (fila?.celdas[col.id] ?? null); }
  if (col.tipo === "persona") return { id: v, t: opcionesDe(col, fila).find((o) => o.v === v)?.t ?? "" };
  return v;
}
/** Comillas en todo y un apóstrofo ante = + - @: así una planilla no ejecuta el contenido como fórmula. */
const csv = (s: string) => `"${(/^[=+\-@\t]/.test(s) ? `'${s}` : s).replaceAll('"', '""')}"`;

/* ---------- Fila ---------- */
interface PropsFila { fila: Fila; columnas: Columna[]; color: string; marcada: boolean; marcar: (id: string, si: boolean, rango: boolean) => void; abrir: Abrir; cambiar: Cambiar; renombrar?: (f: Fila, v: string | null) => void; href?: string; sub?: boolean; abierta?: boolean; desplegar?: (id: string) => void; activa: boolean; panel?: boolean }
const FilaTabla = memo(function FilaTabla({ fila, columnas, color, marcada, marcar, abrir, cambiar, renombrar, href, sub, abierta, desplegar, activa, panel }: PropsFila) {
  const [edita, setEdita] = useState(false);
  return <tr data-fila={fila.id} data-sub={sub} data-marcada={marcada} data-activa={activa} data-cerrada={fila.cerrada}>
    <th scope="row" className="tb-nombre" style={{ "--g": color } as React.CSSProperties}><div>
      <input type="checkbox" aria-label={`Seleccionar ${fila.nombre}`} checked={marcada} onChange={() => {}} onClick={(e: MouseEvent<HTMLInputElement>) => marcar(fila.id, e.currentTarget.checked, e.shiftKey)} />
      {desplegar && !sub && <button type="button" className="tb-flecha" aria-expanded={abierta} aria-label={`Subelementos de ${fila.nombre}`} onClick={() => desplegar(fila.id)} data-vacia={!fila.sub?.length}>›</button>}
      {edita ? <Entrada tipo="texto" valor={fila.nombre} etiqueta="Nombre" guardar={(v) => renombrar!(fila, v)} cerrar={() => setEdita(false)} />
        : <span className="tb-texto">{fila.externo ? <a href={fila.href} target="_blank" rel="noreferrer">{fila.nombre}</a> : href ? <Link href={href} scroll={false} title={fila.nombre}>{fila.nombre}</Link> : <span>{fila.nombre}</span>}{fila.detalle && <small>{fila.detalle}</small>}</span>}
      {!!fila.sub?.length && !sub && <span className="tb-cuenta" title="Subelementos">{fila.sub.length}</span>}
      {renombrar && !fila.fija && !edita && <button type="button" className="tb-lapiz" aria-label={`Cambiar el nombre de ${fila.nombre}`} onClick={() => setEdita(true)}><Lapiz /></button>}
      {panel && <Globo id={fila.id} n={fila.comentarios ?? 0} nombre={fila.nombre} />}
    </div></th>
    {columnas.map((c) => <td key={c.id} data-tipo={c.tipo}><Celda col={c} fila={fila} abrir={abrir} cambiar={cambiar} /></td>)}
    <td className="tb-relleno" />
  </tr>;
});
function useRutaPanel() {
  const ruta = usePathname(), p = useSearchParams();
  return useCallback((id: string, seccion?: string) => { const q = new URLSearchParams(p); q.set("elemento", id); if (seccion) q.set("seccion", seccion); else q.delete("seccion"); return `${ruta}?${q}`; }, [ruta, p]);
}
function Globo({ id, n, nombre }: { id: string; n: number; nombre: string }) {
  const a = useRutaPanel();
  return <Link className="tb-globo" data-n={n > 0} href={a(id, "conversacion")} scroll={false} aria-label={n ? `${n} comentarios en ${nombre}` : `Comentar ${nombre}`}><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3c4.200 0 7.200 2.700 7.200 6.200s-3 6.200-7.200 6.200c-.8 0-1.500-.1-2.200-.3L4.200 17l.8-3.100C3.600 12.800 2.800 11.100 2.800 9.200 2.800 5.700 5.800 3 10 3z" /></svg>{n > 0 && <span>{n}</span>}</Link>;
}

/** Fila para escribir y agregar con Intro. Si algo falla, el texto se conserva. */
function Agregar({ texto, tablero, destino, elige, columnas, sub, color }: { texto: string; tablero: string; destino: Destino; elige?: { etiqueta: string; opciones: { v: string; t: string }[] }; columnas: number; sub?: boolean; color: string }) {
  const [v, setV] = useState(""), [elegido, setElegido] = useState(""), [ocupado, iniciar] = useTransition();
  const avisar = useAvisar(), ref = useRef<HTMLInputElement>(null);
  const enviar = () => {
    if (!v.trim() || ocupado) return;
    if (elige && !elegido) { avisar(`Elige ${elige.etiqueta.toLowerCase()} para agregarla.`, true); return; }
    iniciar(async () => {
      try { const r = await agregarFila(tablero, v.trim(), { ...destino, ...(elige ? { clienteId: elegido } : {}) }); if (!r.ok) avisar(Object.values(r.campos ?? {})[0] ?? r.error, true); else setV(""); }
      catch (e) { avisar(sinRespuesta(e, "No hubo respuesta del servidor. Vuelve a intentarlo: tu texto sigue aquí."), true); }
      ref.current?.focus();
    });
  };
  return <tr className="tb-agregar" data-sub={sub}><th className="tb-nombre" style={{ "--g": color } as React.CSSProperties}><div><input ref={ref} value={v} readOnly={ocupado} placeholder={`+ ${texto}`} aria-label={texto} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") enviar(); if (e.key === "Escape") setV(""); }} /></div></th>
    <td colSpan={columnas + 1}>{v && <span className="tb-confirma">{elige && <select aria-label={elige.etiqueta} value={elegido} onChange={(e) => setElegido(e.target.value)}><option value="">{elige.etiqueta}…</option>{elige.opciones.map((o) => <option key={o.v} value={o.v}>{o.t}</option>)}</select>}<button type="button" className="boton chico principal" disabled={ocupado} onClick={enviar}>{ocupado ? "Agregando…" : "Agregar"}</button></span>}</td></tr>;
}

/** Resumen al pie de cada grupo: distribución de estados, sumas por moneda y rango de fechas. */
function Pie({ col, filas }: { col: Columna; filas: Fila[] }) {
  if (col.tipo === "estado") {
    const n = new Map<string, { t: string; c: string; n: number }>();
    for (const f of filas) { const v = claveDe(col, f); if (!v) continue; const x = n.get(v) ?? { t: textoDe(col, f), c: colorOpcion(opcionesDe(col, f).find((o) => o.v === v) ?? { v, t: "" }), n: 0 }; x.n++; n.set(v, x); }
    const l = [...n.values()], texto = l.map((x) => `${x.t}: ${x.n}`).join(", ");
    return l.length ? <span className="tb-barra" role="img" aria-label={texto} title={texto}>{l.map((x) => <i key={x.t} style={{ background: x.c, flexGrow: x.n }} />)}</span> : null;
  }
  if (col.tipo === "dinero" && col.suma) return <>{totales(col, filas).map((t) => <b key={t}>{t}</b>)}</>;
  if (col.tipo === "numero" && col.suma) return <b>{textoNumero(col, sumaNumeros(col, filas))}</b>;
  if (col.tipo === "fecha") { const l = filas.map((f) => f.celdas[col.id]).filter((x): x is string => typeof x === "string").sort(); if (!l.length) return null; const corto = (x: string) => formatearFecha(x).replace(/\s+(de\s+)?\d{4}$/, ""); return <small>{l[0] === l.at(-1) ? corto(l[0]!) : `${corto(l[0]!)} – ${corto(l.at(-1)!)}`}</small>; }
  if (col.tipo === "avance") { const l = filas.map((f) => avance(f.celdas[col.id] ?? null)).filter((x) => !!x), de = l.reduce((s, x) => s + x.de, 0); return de ? <small>{l.reduce((s, x) => s + x.n, 0)} de {de}</small> : null; }
  return null;
}

/* ---------- Tablero ---------- */
const FORMA = { tabla: "Tabla", tablero: "Kanban", calendario: "Calendario" } as const;
/** Cada vista guardada parte de cero con lo que tiene guardado. Descartar es volver a partir. */
export function Tablero(p: { datos: DatosTablero; nuevo?: ReactNode }) {
  const id = useSearchParams().get("v"), vista = p.datos.vistas.lista.find((v) => v.id === id), [vez, setVez] = useState(0);
  return <Contenido key={vista ? `${vista.id}:${vista.version}:${vez}` : "completo"} {...p} vista={vista} perdida={!!id && !vista} descartar={() => setVez(vez + 1)} />;
}
function Contenido({ datos, nuevo, vista: guardada, perdida, descartar }: { datos: DatosTablero; nuevo?: ReactNode; vista?: Vista; perdida: boolean; descartar: () => void }) {
  const { columnas, editor } = datos, de = guardada?.contenido;
  const params = useSearchParams(), rutaPanel = useRutaPanel(), avisar = useAvisar();
  const pide = params.get("vista") ?? de?.forma, vista = pide === "tablero" && datos.kanban ? "tablero" : pide === "calendario" && datos.calendario ? "calendario" : "tabla";
  const activo = params.get("elemento");
  const [pref, setPref] = useState<Preferencias>(de ? { ocultas: de.ocultas, orden: de.orden, agrupar: de.agrupar ?? undefined } : {});
  const [q, setQ] = useState(de?.busqueda ?? datos.busqueda ?? ""), busca = normal(useDeferredValue(q).trim());
  const [filtros, setFiltros] = useState<Record<string, string[]>>(de?.filtros ?? {});
  const [marcadas, setMarcadas] = useState<ReadonlySet<string>>(new Set());
  const [abiertas, setAbiertas] = useState<ReadonlySet<string>>(new Set());
  const [capa, setCapa] = useState<Capa | null>(null);
  const [pedido, setPedido] = useState<{ ids: string[]; col: Columna; v: string | null; p: Pedido } | null>(null);
  const [columna, setColumna] = useState<{ col?: Columna } | null>(null);
  const [ocupado, iniciar] = useTransition();
  const [filas, poner] = useOptimistic(datos.filas, (l: Fila[], c: { ids: string[]; col: Columna | null; v: string | null }) => {
    const una = (f: Fila): Fila => {
      if (!c.ids.includes(f.id)) return f.sub?.some((s) => c.ids.includes(s.id)) ? { ...f, sub: f.sub.map(una) } : f;
      if (!c.col) return { ...f, nombre: c.v ?? f.nombre };
      return { ...f, celdas: { ...f.celdas, [c.col.id]: valorNuevo(c.col, f, c.v) }, ...(c.col.id === datos.columnaGrupo ? { grupo: c.v ?? "" } : {}) };
    };
    return l.map(una);
  });

  // Las preferencias son de este navegador: se leen después de montar para no diferir de lo que envió el servidor.
  const llave = `soren:tablero:${datos.id}`;
  // Con una vista abierta, solo los grupos plegados vienen de aquí: lo demás es de la vista y se guarda en ella.
  const deEsteNavegador = useCallback((): Preferencias => { try { return JSON.parse(localStorage.getItem(llave) ?? "{}"); } catch { return {}; } }, [llave]);
  const conVista = !!guardada;
  useEffect(() => { const l = deEsteNavegador(); setPref((p) => (conVista ? { ...p, plegados: l.plegados } : l)); }, [deEsteNavegador, conVista]);
  const guardar = (c: Partial<Preferencias>) => { const n = { ...pref, ...c }; setPref(n); try { localStorage.setItem(llave, JSON.stringify(conVista ? { ...deEsteNavegador(), plegados: n.plegados } : n)); } catch { /* almacenamiento bloqueado */ } };

  const correr = useCallback(async (accion: () => Promise<Resultado>) => {
    try { const r = await accion(); if (!r.ok) avisar(Object.values(r.campos ?? {})[0] ?? r.error, true); else if (r.mensaje) avisar(r.mensaje); return r.ok; }
    catch (e) { avisar(sinRespuesta(e, "No hubo respuesta del servidor. El cambio no se guardó."), true); return false; }
  }, [avisar]);
  const cambiar: Cambiar = useCallback((fila, col, v) => {
    const p = col.pide?.[v ?? ""] ?? col.pide?.["*"];
    if (p) { const actual = fila.celdas[col.id]; setPedido({ ids: [fila.id], col, v, p: { ...p, campos: p.campos.map((c) => (c.nombre === col.id && typeof actual === "string" ? { ...c, valor: actual } : c)) } }); return; }
    iniciar(async () => { poner({ ids: [fila.id], col, v }); await correr(() => editarCelda(editor!, fila.id, col.id, v)); });
  }, [correr, editor, poner]);
  const renombrar = useCallback((fila: Fila, v: string | null) => { if (v) iniciar(async () => { poner({ ids: [fila.id], col: null, v }); await correr(() => editarCelda(editor!, fila.id, datos.campoNombre!, v)); }); }, [correr, editor, poner, datos.campoNombre]);
  const abrir: Abrir = useCallback((fila, col, ancla) => setCapa({ que: "celda", fila, col, ancla }), []);
  const alLote = (col: Columna, v: string | null) => {
    const ids = [...marcadas], p = col.pide?.[v ?? ""];
    if (p) { setPedido({ ids, col, v, p }); return; }
    iniciar(async () => { poner({ ids, col, v }); if (await correr(() => editarVarias(editor!, ids, col.id, v))) setMarcadas(new Set()); });
  };

  /* Filtrar, ordenar y agrupar ocurre aquí, sobre filas que el servidor ya autorizó. */
  const visibles = useMemo(() => {
    const coincide = (f: Fila) => normal([f.nombre, f.detalle ?? "", ...columnas.map((c) => textoDe(c, f))].join(" ")).includes(busca);
    const activos = Object.entries(filtros).filter(([, v]) => v.length).flatMap(([id, v]) => { const c = columnas.find((x) => x.id === id); return c ? [[c, v] as const] : []; });
    const l = filas.filter((f) => (!busca || coincide(f) || f.sub?.some(coincide)) && activos.every(([c, v]) => v.includes(claveDe(c, f)) || (c.tipo === "persona" && f.sub?.some((s) => v.includes(claveDe(c, s))))));
    const o = pref.orden, col = o && columnas.find((c) => c.id === o.col);
    if (o?.col === "nombre") l.sort((a, b) => (o.desc ? -1 : 1) * a.nombre.localeCompare(b.nombre, "es", { numeric: true }));
    else if (o && col) l.sort((a, b) => { const [x, y] = [a.celdas[col.id] ?? null, b.celdas[col.id] ?? null]; return (x === null) !== (y === null) ? comparar(col, a, b) : (o.desc ? -1 : 1) * comparar(col, a, b); });
    return l;
  }, [filas, columnas, busca, filtros, pref.orden]);
  const ocultas = pref.ocultas ?? columnas.filter((x) => x.oculta).map((x) => x.id), mostradas = columnas.filter((c) => !ocultas.includes(c.id));
  const porOtra = columnas.find((c) => c.id === pref.agrupar);
  const acotado = !!busca || Object.values(filtros).some((v) => v.length);
  const grupos: (Grupo & { filas: Fila[] })[] = useMemo(() => {
    if (!porOtra) return datos.grupos.map((g) => ({ ...g, filas: visibles.filter((f) => f.grupo === g.id) }));
    const m = new Map<string, Fila[]>();
    for (const f of [...visibles].sort((a, b) => comparar(porOtra, a, b))) { const k = claveDe(porOtra, f); m.set(k, [...(m.get(k) ?? []), f]); }
    return [...m].map(([k, l]) => ({ id: `${porOtra.id}:${k}`, t: k ? textoDe(porOtra, l[0]!) : `Sin ${porOtra.t.toLowerCase()}`, c: porOtra.tipo === "estado" && k ? colorOpcion(opcionesDe(porOtra, l[0]!).find((o) => o.v === k) ?? { v: k, t: "" }) : colorEstable(k), filas: pref.orden ? visibles.filter((f) => l.includes(f)) : l }));
  }, [visibles, porOtra, datos.grupos, pref.orden]);
  const enPantalla = grupos.filter((g) => g.filas.length || (!acotado && g.agrega));

  const ultima = useRef<string | null>(null);
  const orden = useRef<string[]>([]);
  orden.current = enPantalla.flatMap((g) => (pref.plegados?.includes(g.id) ? [] : g.filas.flatMap((f) => [f.id, ...(abiertas.has(f.id) ? (f.sub ?? []).map((s) => s.id) : [])])));
  const marcar = useCallback((id: string, si: boolean, rango: boolean) => {
    const l = orden.current, [a, b] = [l.indexOf(ultima.current ?? id), l.indexOf(id)], ids = rango && a >= 0 ? l.slice(Math.min(a, b), Math.max(a, b) + 1) : [id];
    ultima.current = id;
    setMarcadas((s) => { const n = new Set(s); for (const x of ids) if (si) n.add(x); else n.delete(x); return n; });
  }, []);
  const desplegar = useCallback((id: string) => setAbiertas((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; }), []);
  const hrefDe = useCallback((f: Fila) => f.href ?? (datos.panel ? rutaPanel(f.id) : undefined), [datos.panel, rutaPanel]);
  const verVista = (v: string) => { const p = new URLSearchParams(params); if (v === (de?.forma ?? "tabla")) p.delete("vista"); else p.set("vista", v); history.replaceState(null, "", `?${p}`); };

  const flechas = (e: KeyboardEvent<HTMLDivElement>) => {
    const d = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
    if (!d || !(e.target instanceof HTMLButtonElement) || !e.target.classList.contains("celda")) return;
    const filasDom = [...e.currentTarget.querySelectorAll<HTMLTableRowElement>("tr[data-fila]")], celda = e.target.closest("td")!;
    let [f, c] = [filasDom.indexOf(celda.parentElement as HTMLTableRowElement), celda.cellIndex];
    for (;;) { f += d[0]!; c += d[1]!; const x = filasDom[f]?.cells[c]; if (!x) return; const b = x.querySelector<HTMLElement>("button.celda"); if (b) { e.preventDefault(); b.focus(); return; } }
  };
  const exportar = () => {
    const l = filas.flatMap((f) => [f, ...(f.sub ?? [])]).filter((f) => marcadas.has(f.id));
    const texto = [[datos.columnaNombre, ...mostradas.map((c) => c.t)], ...l.map((f) => [f.nombre, ...mostradas.map((c) => textoDe(c, f))])].map((r) => r.map(csv).join(";")).join("\r\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\ufeff", texto], { type: "text/csv;charset=utf-8" })); a.download = `${datos.id.replace(/[^\w-]+/g, "-")}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const contenido = (): ContenidoVista => ({ forma: vista, busqueda: q.trim(), filtros: filtros, orden: pref.orden ?? null, agrupar: pref.agrupar ?? null, ocultas });
  const ids = new Set(columnas.map((c) => c.id)), cambiada = !!de && firmaVista(contenido(), ids) !== firmaVista(de, ids);
  const cerrarCapa = useCallback(() => setCapa(null), []);
  const boton = (que: "persona" | "filtrar" | "ordenar" | "ocultar" | "agrupar", on: boolean, children: ReactNode) => <button type="button" className="tb-boton" data-activo={on} aria-haspopup="dialog" onClick={(e) => setCapa({ que, ancla: e.currentTarget.getBoundingClientRect() })}>{children}</button>;
  const colPersona = columnas.find((c) => c.tipo === "persona"), filtrables = columnas.filter(seFiltra);
  const nFiltros = Object.entries(filtros).filter(([k, v]) => v.length && k !== colPersona?.id).length, nPersona = colPersona ? (filtros[colPersona.id]?.length ?? 0) : 0;
  const alternar = (col: string, v: string) => setFiltros((x) => { const l = x[col] ?? []; return { ...x, [col]: l.includes(v) ? l.filter((y) => y !== v) : [...l, v] }; });
  const valores = (c: Columna) => { const m = new Map<string, { t: string; n: number }>(); for (const f of filas.flatMap((x) => (c.tipo === "persona" ? [x, ...(x.sub ?? [])] : [x]))) { const k = claveDe(c, f), x = m.get(k) ?? { t: k ? textoDe(c, f) : c.tipo === "persona" ? "Sin asignar" : "En blanco", n: 0 }; x.n++; m.set(k, x); } for (const k of filtros[c.id] ?? []) if (!m.has(k)) m.set(k, { t: opcionesDe(c).find((o) => o.v === k)?.t ?? "Sin registros ahora", n: 0 }); return [...m].sort(([a, x], [b, y]) => (!a ? 1 : !b ? -1 : x.t.localeCompare(y.t, "es"))); };
  const fichas = (c: Columna) => valores(c).map(([v, x]) => <button key={v} type="button" className="tb-ficha" aria-pressed={!!filtros[c.id]?.includes(v)} onClick={() => alternar(c.id, v)}>{c.tipo === "persona" && v && <Avatar p={{ id: v, t: x.t }} />}{x.t}<small>{x.n}</small></button>);
  const seleccionables = columnas.filter((c) => editor && c.edita && c.opciones && ["estado", "persona", "opcion"].includes(c.tipo));
  const colKanban = columnas.find((c) => c.id === datos.kanban), colMes = columnas.find((c) => c.id === datos.calendario);
  const propias = datos.propias, administra = !!propias?.administra, propiasVisibles = columnas.filter((c) => c.propia);
  const ocultar = (id: string) => { const o = columnas.filter((x) => !mostradas.includes(x)).map((x) => x.id); guardar({ ocultas: o.includes(id) ? o.filter((x) => x !== id) : [...o, id] }); };
  const conColumna = (accion: () => Promise<Resultado>) => { setCapa(null); iniciar(async () => { await correr(accion); }); };
  const anchoTotal = mostradas.reduce((s, c) => s + (c.ancho ?? ANCHO[c.tipo]), 0);

  return <section className="tb" aria-busy={ocupado}>
    <div className="tb-barraH">
      {nuevo}
      <MenuVistas datos={datos} vista={guardada} cambiada={cambiada} actual={contenido} descartar={() => { const p = new URLSearchParams(params); p.delete("vista"); history.replaceState(null, "", `?${p}`); descartar(); }} />
      {(colKanban || colMes) && <div className="tb-vistas" role="group" aria-label="Forma">{(["tabla", ...(colKanban ? ["tablero" as const] : []), ...(colMes ? ["calendario" as const] : [])] as const).map((v) => <button key={v} type="button" aria-pressed={vista === v} onClick={() => verVista(v)}>{FORMA[v]}</button>)}</div>}
      <label className="tb-buscar"><span className="oculto">Buscar en este tablero</span><input type="search" placeholder="Buscar" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      {colPersona && boton("persona", nPersona > 0, `Persona${nPersona ? ` · ${nPersona}` : ""}`)}
      {filtrables.length > 0 && boton("filtrar", nFiltros > 0, `Filtrar${nFiltros ? ` · ${nFiltros}` : ""}`)}
      {boton("ordenar", !!pref.orden, "Ordenar")}
      {vista === "tabla" && <>{boton("ocultar", !!pref.ocultas && mostradas.length < columnas.length, `Columnas${mostradas.length < columnas.length ? ` · ${columnas.length - mostradas.length} ${columnas.length - mostradas.length === 1 ? "oculta" : "ocultas"}` : ""}`)}{filtrables.length > 0 && boton("agrupar", !!porOtra, `Agrupar${porOtra ? `: ${porOtra.t}` : ""}`)}</>}
      {datos.filtro && <Link className="tb-ficha" aria-pressed="true" href={datos.filtro.quitar}>{datos.filtro.t} ✕<span className="oculto"> Quitar filtro</span></Link>}
      {acotado && <button type="button" className="boton texto chico" onClick={() => { setFiltros({}); setQ(""); }}>Limpiar</button>}
    </div>
    {perdida && <p className="menor aviso" role="status">Esa vista ya no existe o es personal de otra persona. Se muestra el tablero completo.</p>}
    {de && filtroPerdido(de, ids) && <p className="menor aviso" role="status">Esta vista filtraba por una columna que ya no está: puede mostrar más registros de los previstos.</p>}
    {datos.aviso && <p className="menor aviso">{datos.aviso}</p>}

    {!filas.length && !datos.grupos.some((g) => g.agrega) ? <div className="vacio"><b>{datos.vacio?.t ?? "Sin registros"}</b>{datos.vacio?.d}</div>
      : acotado && !visibles.length ? <div className="vacio"><b>Nada coincide con la búsqueda y los filtros</b>Cambia los criterios o usa Limpiar.</div>
      : vista === "tablero" && colKanban ? <Kanban filas={visibles} columnas={columnas} por={colKanban} tarjeta={datos.tarjeta ?? []} hrefDe={hrefDe} abrir={abrir} cambiar={cambiar} />
      : vista === "calendario" && colMes ? <Mes filas={visibles} columnas={columnas} por={colMes} hrefDe={hrefDe} />
      : <div className="tb-marco" onKeyDown={flechas}>{enPantalla.map((g) => { const plegado = !!pref.plegados?.includes(g.id), ids = g.filas.map((f) => f.id), todas = ids.length > 0 && ids.every((i) => marcadas.has(i));
        return <section key={g.id} className="tb-grupo" style={{ "--g": g.c } as React.CSSProperties}>
          <h2><button type="button" aria-expanded={!plegado} onClick={() => guardar({ plegados: plegado ? pref.plegados!.filter((x) => x !== g.id) : [...(pref.plegados ?? []), g.id] })}><span className="tb-flecha" aria-hidden="true" data-abierta={!plegado}>›</span>{g.t}</button><small>{g.filas.length === 1 ? "1 elemento" : `${g.filas.length} elementos`}</small></h2>
          {!plegado && <table style={{ minWidth: `calc(var(--tb-nombre) + ${anchoTotal + (administra ? 48 : 0)}px)` }}><caption className="oculto">{g.t}</caption>
            <colgroup><col className="tb-colnombre" />{mostradas.map((c) => <col key={c.id} style={{ width: c.ancho ?? ANCHO[c.tipo] }} />)}<col /></colgroup>
            <thead><tr><th scope="col" className="tb-nombre"><div><input type="checkbox" aria-label={`Seleccionar todo en ${g.t}`} checked={todas} disabled={!ids.length} onChange={() => setMarcadas((s) => { const n = new Set(s); for (const i of ids) if (todas) n.delete(i); else n.add(i); return n; })} />{datos.columnaNombre}</div></th>{mostradas.map((c) => <th key={c.id} scope="col" data-tipo={c.tipo} title={c.nota} aria-sort={pref.orden?.col === c.id ? (pref.orden.desc ? "descending" : "ascending") : undefined}><button type="button" className="tb-titulo" aria-haspopup="dialog" onClick={(e) => setCapa({ que: "columna", col: c, ancla: e.currentTarget.getBoundingClientRect() })}><span>{c.t}</span>{pref.orden?.col === c.id && (pref.orden.desc ? " ↓" : " ↑")}</button></th>)}<th className="tb-relleno">{administra && <button type="button" className="tb-mas" aria-label="Nueva columna" title="Nueva columna" onClick={() => setColumna({})}>+</button>}</th></tr></thead>
            <tbody>{g.filas.map((f) => { const abierta = abiertas.has(f.id) || (!!busca && !!f.sub?.some((s) => normal(s.nombre).includes(busca))), subs = !!f.sub?.length || !!datos.agregar?.sub, comun = { columnas: mostradas, color: g.c, marcar, abrir, cambiar, renombrar: editor && datos.campoNombre ? renombrar : undefined, panel: datos.panel && !!editor };
              return [<FilaTabla key={f.id} {...comun} fila={f} marcada={marcadas.has(f.id)} href={hrefDe(f)} abierta={abierta} desplegar={subs ? desplegar : undefined} activa={activo === f.id} />,
                ...(abierta ? (f.sub ?? []).map((s) => <FilaTabla key={s.id} {...comun} sub fila={s} marcada={marcadas.has(s.id)} href={hrefDe(s)} activa={activo === s.id} />) : []),
                ...(abierta && datos.agregar?.sub && !f.fija ? [<Agregar key={`${f.id}+`} sub texto={datos.agregar.sub} tablero={editor!} destino={{ ...datos.agregar.destino, padreId: f.id, grupo: f.grupo }} columnas={mostradas.length} color={g.c} />] : [])]; })}
              {g.agrega && datos.agregar && !porOtra && <Agregar texto={datos.agregar.texto} tablero={editor!} destino={{ ...datos.agregar.destino, grupo: g.id }} elige={datos.agregar.elige} columnas={mostradas.length} color={g.c} />}</tbody>
            {g.filas.length > 0 && <tfoot><tr><td className="tb-nombre" />{mostradas.map((c) => <td key={c.id} data-tipo={c.tipo}><Pie col={c} filas={g.filas} /></td>)}<td className="tb-relleno" /></tr></tfoot>}
          </table>}
        </section>; })}
        {datos.agregar?.grupo && !acotado && !porOtra && <table className="tb-nuevogrupo"><tbody><Agregar texto={datos.agregar.grupo} tablero="fases" destino={datos.agregar.destino ?? {}} columnas={0} color="var(--linea-fuerte)" /></tbody></table>}
      </div>}

    {marcadas.size > 0 && <div className="tb-lote" role="region" aria-label="Acciones sobre la selección"><b>{marcadas.size}</b><span>{marcadas.size === 1 ? "seleccionado" : "seleccionados"}</span>
      {seleccionables.map((c) => <button key={c.id} type="button" className="boton chico" disabled={ocupado} onClick={(e) => setCapa({ que: "lote", col: c, ancla: e.currentTarget.getBoundingClientRect() })}>{c.t}</button>)}
      <button type="button" className="boton chico" onClick={exportar}>Exportar CSV</button><button type="button" className="boton chico texto" onClick={() => setMarcadas(new Set())}>Quitar selección</button></div>}

    {capa && <Flotante key={`${capa.que}${capa.ancla.left}${capa.ancla.top}`} ancla={capa.ancla} cerrar={cerrarCapa} etiqueta={capa.que === "celda" ? `${capa.col.t} de ${capa.fila.nombre}` : capa.que === "lote" || capa.que === "columna" ? capa.col.t : { persona: "Filtrar por persona", filtrar: "Filtrar", ordenar: "Ordenar", ocultar: "Columnas visibles", agrupar: "Agrupar" }[capa.que]}>
      {capa.que === "celda" ? <ListaOpciones col={capa.col} fila={capa.fila} elegir={(v) => { setCapa(null); if (v !== claveDe(capa.col, capa.fila)) cambiar(capa.fila, capa.col, v); }} />
        : capa.que === "lote" ? <ListaOpciones col={capa.col} elegir={(v) => { setCapa(null); alLote(capa.col, v); }} />
        : capa.que === "columna" ? <div className="flo-lista"><h3>{capa.col.t}</h3>{capa.col.nota && <p className="minimo">{capa.col.nota}</p>}
          {([[false, "Orden ascendente"], [true, "Orden descendente"]] as const).map(([desc, t]) => { const on = pref.orden?.col === capa.col.id && pref.orden.desc === desc; return <button key={t} type="button" aria-pressed={on} onClick={() => { setCapa(null); guardar({ orden: on ? null : { col: capa.col.id, desc } }); }}>{t}{on && <small>Quitar</small>}</button>; })}
          {seFiltra(capa.col) && <button type="button" aria-pressed={porOtra === capa.col} onClick={() => { setCapa(null); guardar({ agrupar: porOtra === capa.col ? undefined : capa.col.id }); }}>Agrupar por esta columna</button>}
          <button type="button" onClick={() => { setCapa(null); ocultar(capa.col.id); }}>Ocultar para mí</button>
          {administra && capa.col.propia && <><hr /><button type="button" onClick={() => { setCapa(null); setColumna({ col: capa.col }); }}>Editar columna</button>
            {propiasVisibles[0] !== capa.col && <button type="button" onClick={() => conColumna(() => moverColumna(capa.col.id, false))}>Mover a la izquierda</button>}
            {propiasVisibles.at(-1) !== capa.col && <button type="button" onClick={() => conColumna(() => moverColumna(capa.col.id, true))}>Mover a la derecha</button>}
            <button type="button" onClick={() => conColumna(() => archivarColumna(capa.col.id, true))}>Archivar para todos</button></>}</div>
        : capa.que === "persona" ? <div className="flo-valores"><h3>Persona</h3><div>{fichas(colPersona!)}</div></div>
        : capa.que === "filtrar" ? <div className="flo-valores">{filtrables.filter((c) => c !== colPersona).map((c) => <section key={c.id}><h3>{c.t}</h3><div>{fichas(c)}</div></section>)}</div>
        : capa.que === "ordenar" ? <div className="flo-lista"><h3>Ordenar por</h3>{[{ id: "nombre", t: datos.columnaNombre }, ...columnas].map((c) => { const on = pref.orden?.col === c.id; return <button key={c.id} type="button" aria-pressed={on} onClick={() => guardar({ orden: on ? (pref.orden!.desc ? null : { col: c.id, desc: true }) : { col: c.id, desc: false } })}>{c.t}<small>{on ? (pref.orden!.desc ? "Descendente" : "Ascendente") : ""}</small></button>; })}<p className="minimo">Pulsa otra vez para invertir y una tercera para quitar el orden.</p></div>
        : capa.que === "ocultar" ? <div className="flo-lista"><h3>Columnas visibles</h3>{columnas.map((c) => <label key={c.id} className="opcion"><input type="checkbox" checked={mostradas.includes(c)} onChange={() => ocultar(c.id)} />{c.t}</label>)}
          {administra && <button type="button" className="quitar" onClick={() => { setCapa(null); setColumna({}); }}>+ Nueva columna</button>}
          {administra && propias!.archivadas.length > 0 && <><h3>Archivadas</h3>{propias!.archivadas.map((c) => <button key={c.id} type="button" onClick={() => conColumna(() => archivarColumna(c.id, false))}>{c.t}<small>Devolver</small></button>)}</>}</div>
        : <div className="flo-lista"><h3>Agrupar por</h3><button type="button" aria-pressed={!porOtra} onClick={() => { setCapa(null); guardar({ agrupar: undefined }); }}>Grupos del tablero</button>{filtrables.map((c) => <button key={c.id} type="button" aria-pressed={porOtra === c} onClick={() => { setCapa(null); guardar({ agrupar: c.id }); }}>{c.t}</button>)}</div>}
    </Flotante>}
    {columna && propias && <DialogoColumna propias={propias} col={columna.col} cerrar={() => setColumna(null)} />}
    {pedido && <DialogoAbierto titulo={pedido.p.titulo} cerrar={() => setPedido(null)}><Formulario enviar={pedido.p.enviar} accion={async (f) => { const r = pedido.ids.length === 1 ? await editarCeldaCon(editor!, pedido.ids[0]!, pedido.col.id, pedido.v, f) : await editarVariasCon(editor!, pedido.ids, pedido.col.id, pedido.v, f); if (r.ok) setMarcadas(new Set()); return r; }}>{pedido.p.nota && <p className="tenue">{pedido.p.nota}</p>}{pedido.p.campos.map((c) => <Campo key={c.nombre} {...c} />)}</Formulario></DialogoAbierto>}
  </section>;
}
