"use client";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";
import { formatearFecha, sumarDias } from "@/dominio/fechas";
import type { ProyectoObra } from "@/modulos/operaciones";
import { DialogoAbierto, sinRespuesta, useAvisar } from "@/ui/cliente";
import type { Resultado } from "@/web/ejecutar";
import { cambiarFase } from "@/web/acciones/operaciones";
import { editarCelda } from "@/web/acciones/tableros";
import { Difuso, isometria, profundidad, v } from "./isometria";

const dias = (desde: string, hasta: string) => Math.round((Date.parse(hasta) - Date.parse(desde)) / 86_400_000);
const n = (x: number, uno: string, varios = `${uno}s`) => `${x} ${x === 1 ? uno : varios}`;
const filtros = (hoy: string) => ({
  todos: { t: "Todos", es: (_: ProyectoObra) => true },
  atraso: { t: "Con atraso", es: (p: ProyectoObra) => p.atraso },
  pronto: { t: "Terminan en 15 días", es: (p: ProyectoObra) => p.estado === "en_desarrollo" && !!p.termino_previsto && p.termino_previsto >= hoy && p.termino_previsto <= sumarDias(hoy, 15) },
  sin: { t: "Sin responsable", es: (p: ProyectoObra) => !p.responsable_id },
  congelados: { t: "Congelados", es: (p: ProyectoObra) => p.estado === "congelado" },
});
type Filtro = keyof ReturnType<typeof filtros>;
const actual = (p: ProyectoObra) => p.fases.findIndex((f) => f.id === p.fase_actual_id);

interface Props { proyectos: ProyectoObra[]; hoy: string; edita: boolean; personas: { id: string; nombre: string }[]; elegido?: string; filtro?: string; nace?: boolean }
export function Obra({ proyectos, hoy, edita, personas, elegido, filtro, nace }: Props) {
  const F = filtros(hoy), [fil, setFil] = useState<Filtro>(filtro && Object.hasOwn(F, filtro) ? (filtro as Filtro) : "todos");
  const [sel, setSel] = useState(elegido && proyectos.some((p) => p.id === elegido) ? elegido : null);
  const p = proyectos.find((x) => x.id === sel) ?? proyectos.find((x) => F[fil].es(x) && x.atraso) ?? proyectos.find(F[fil].es) ?? proyectos[0]!;
  // Lo elegido queda en la dirección: recargar o compartir el enlace abre lo mismo.
  const anotar = (s: string | null, f: Filtro) => { const q = new URLSearchParams(); if (f !== "todos") q.set("filtro", f); if (s) q.set("proyecto", s); history.replaceState(null, "", q.size ? `?${q}` : location.pathname); };
  const elegir = (id: string) => { setSel(id); anotar(id, fil); };
  // La caída del proyecto recién creado se ve una vez: al recargar ya está en su lugar.
  useEffect(() => { if (nace) { const q = new URLSearchParams(location.search); q.delete("nace"); history.replaceState(null, "", `?${q}`); } }, [nace]);
  const filtrar = (f: Filtro) => { const s = sel && F[f].es(p) ? sel : null; setFil(f); setSel(s); anotar(s, f); };
  return <div className="escena" data-area="operaciones">
    <div className="escena-campo">
      <header className="escena-enc"><div><h1>Operaciones</h1><p>Cada edificio es un proyecto; cada piso, una fase.</p></div>
        <nav className="escena-atajos" aria-label="Más de Operaciones"><Link href="/operaciones/proyectos">Ver como tabla</Link><Link href="/operaciones/calendario">Calendario</Link><Link href="/operaciones/plantillas">Plantillas</Link></nav>
        <div className="escena-filtros" role="group" aria-label="Destacar proyectos">{(Object.keys(F) as Filtro[]).map((k) => { const c = proyectos.filter(F[k].es).length; return (k === "todos" || c > 0 || k === fil) && <button key={k} type="button" className="chip" aria-pressed={fil === k} onClick={() => filtrar(k)}>{F[k].t} {c}</button>; })}</div>
      </header>
      <Maqueta proyectos={proyectos} elegido={p.id} pasa={F[fil].es} elegir={elegir} nace={nace ? elegido : undefined} />
    </div>
    <Ficha key={p.id} p={p} hoy={hoy} edita={edita} personas={personas} />
  </div>;
}

function Maqueta({ proyectos, elegido, pasa, elegir, nace }: { nace?: string; proyectos: ProyectoObra[]; elegido: string; pasa: (p: ProyectoObra) => boolean; elegir: (id: string) => void }) {
  const total = proyectos.length, filas = total <= 3 ? 1 : total <= 10 ? 2 : total <= 18 ? 3 : total <= 32 ? 4 : 5, cols = Math.ceil(total / filas), SX = 4.1, SY = filas > 2 ? 5.4 : 6.6, L = 2.3, U = 40;
  const mayor = Math.max(8, ...proyectos.map((p) => p.fases.length)), h = 3.52 / mayor, X = cols * SX + 0.6, Y = (filas - 1) * SY + 3.4;
  const W = Math.round((X + Y + 2.4) * 0.866 * U + 40), H = Math.round(((X + Y + 1.6) * 0.5 + 3.5) * U), { P, Caja, Plano, Linea } = isometria(U, (Y + 1.6) * 0.866 * U + 20, 3.4 * U + 20);
  const marco = useRef<HTMLDivElement>(null);
  // Cuando la obra no cabe (celular, o muchos proyectos), parte mostrando el proyecto elegido.
  useEffect(() => { const m = marco.current, e = m?.querySelector<HTMLElement>("[aria-pressed=true]"); if (m && e) m.scrollLeft = e.offsetLeft - m.clientWidth / 2; }, []);
  // Al avanzar de fase, el piso nuevo cae en su lugar.
  const antes = useRef(new Map(proyectos.map((p) => [p.id, actual(p)]))), [sube, setSube] = useState<string | null>(null);
  useLayoutEffect(() => { const x = proyectos.find((p) => antes.current.has(p.id) && actual(p) > antes.current.get(p.id)!); antes.current = new Map(proyectos.map((p) => [p.id, actual(p)])); if (x) setSube(x.id); }, [proyectos]);
  const puestos = proyectos.map((p, i) => ({ p, x: (i % cols) * SX + 0.6, y: Math.floor(i / cols) * SY + 0.6 })).sort(profundidad);
  return <div className="obra" ref={marco}><div className="maqueta" style={v({ "--razon": (W / H).toFixed(4), "--minimo": `${Math.round((W / U) * 21)}px`, "--rotulo": filas === 1 ? "230px" : "148px" })}>
    <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true"><Difuso id="sombra-obra" />
      <Plano l={[[-1, -1, -0.6], [X + 0.6, -1, -0.6], [X + 0.6, Y + 0.6, -0.6], [-1, Y + 0.6, -0.6]]} clase="sombra-suelo obra-sombra" /><Caja x={-1} y={-1} z={-0.3} w={X + 1} d={Y + 1} h={0.3} c="--suelo-canto" clase="suelo" />
      {Array.from({ length: Math.ceil(X) }, (_, x) => <Linea key={x} l={[[x, -1], [x, Y]]} clase="traza" />)}{Array.from({ length: Math.ceil(Y) }, (_, y) => <Linea key={y} l={[[-1, y], [X, y]]} clase="traza" />)}
      {Array.from({ length: filas - 1 }, (_, i) => { const y = (i + 1) * SY - (SY - 3.1) / 2 + 0.05, a = (SY - 3.1) * 0.28; return <g key={i}><Plano l={[[-1, y - a], [X, y - a], [X, y + a], [-1, y + a]]} clase="calle" /><Linea l={[[-0.6, y], [X - 0.4, y]]} clase="eje" /></g>; })}
      {puestos.map(({ p, x, y }) => { const va = actual(p), frio = p.estado === "congelado"; return <g key={p.id} className={nace === p.id ? "torre nace" : "torre"} data-apagada={!pasa(p)} onClick={() => elegir(p.id)}>
        {p.fases.length ? p.fases.map((f, i) => <Caja key={f.id} x={x} y={y} z={i * h} w={L} d={L} h={h * 0.86} c={i > va ? "--fantasma" : frio ? "--congelado" : i === va ? "--cian" : "--area-operaciones"} clase={i > va ? "fan" : i === va && sube === p.id ? "sube" : ""} />) : <Caja x={x} y={y} w={L} d={L} h={0.16} c="--fantasma" clase="fan" />}</g>; })}
    </svg>
    {puestos.map(({ p, x, y }) => { const [a, b] = P(x + L / 2, y + L / 2, Math.max(1, p.fases.length) * h + 0.42); return <button key={p.id} type="button" className="ficha-obra" data-atraso={p.atraso} data-apagada={!pasa(p)} aria-pressed={p.id === elegido} title={`${p.codigo} · ${p.nombre}`} onClick={() => elegir(p.id)} style={{ left: `${((a / W) * 100).toFixed(2)}%`, top: `${((b / H) * 100).toFixed(2)}%` }}>{p.atraso && <i className="faro" aria-hidden="true" />}<span>{p.nombre}</span>{p.atraso && <span className="oculto">, con atraso</span>}{p.estado === "congelado" && <span className="oculto">, congelado</span>}</button>; })}
  </div></div>;
}

function Ficha({ p, hoy, edita, personas }: { p: ProyectoObra; hoy: string; edita: boolean; personas: Props["personas"] }) {
  const [ocupado, iniciar] = useTransition(), avisar = useAvisar(), [duda, setDuda] = useState(false);
  const va = actual(p), fase = p.fases[va], sigue = p.fases[va + 1], previa = p.fases[va - 1], abiertas = fase ? fase.total - fase.completadas : 0;
  const quedan = p.termino_previsto ? dias(hoy, p.termino_previsto) : null, frio = p.estado === "congelado", mueve = edita && !frio;
  const hacer = (accion: () => Promise<Resultado>, listo: string) => iniciar(async () => {
    setDuda(false);
    try { const r = await accion(); avisar(r.ok ? listo : r.error, !r.ok); } catch (e) { avisar(sinRespuesta(e, "No hubo respuesta del servidor. El proyecto no cambió."), true); }
  });
  const avanzar = () => hacer(() => cambiarFase(p.id, sigue!.id), `${p.codigo} pasó a ${sigue!.nombre}.`);
  const terminar = () => hacer(() => editarCelda("proyectos", p.id, "estado", "terminado"), `${p.codigo} quedó terminado.`);
  return <aside className="escena-lado" aria-label="Proyecto elegido" aria-busy={ocupado}>
    <div aria-live="polite"><h2>{p.nombre}</h2><p className="menor tenue">{p.codigo} · {p.cliente}</p></div>
    {frio && <p className="nota-frio"><b>Congelado</b>{p.estado_motivo && `: ${p.estado_motivo}`}</p>}
    {p.fases.length ? <ol className="niveles" reversed>{p.fases.map((f, i) => { const faltan = f.total - f.completadas, por = f.total ? Math.round((f.completadas / f.total) * 100) : 0; return <li key={f.id} data-e={i < va ? "hecha" : i === va ? "actual" : "falta"} style={v({ "--p": `${por}%` })}><span>{f.nombre}</span><span>{i < va ? (faltan ? `${faltan} sin cerrar` : "Lista") : i === va ? (f.total ? `${por} %` : "En curso") : ""}</span></li>; }).reverse()}</ol> : <p className="tenue">Este proyecto no tiene fases. Aplica una plantilla desde su plan de trabajo.</p>}
    <dl className="datos-lado"><dt>Término</dt><dd className={quedan !== null && quedan < 0 && !frio ? "peligro" : undefined}>{quedan === null ? "Sin fecha" : <>{formatearFecha(p.termino_previsto)}<small>{quedan < 0 ? `venció hace ${n(-quedan, "día")}` : quedan === 0 ? "termina hoy" : `${quedan === 1 ? "queda" : "quedan"} ${n(quedan, "día")}`}</small></>}</dd>
      <dt>Tareas atrasadas</dt><dd className={p.atrasadas ? "peligro" : undefined}>{p.atrasadas || "Ninguna"}</dd>
      <dt><label htmlFor="responsable-obra">Responsable</label></dt><dd>{edita ? <select id="responsable-obra" value={p.responsable_id ?? ""} disabled={ocupado} onChange={(e) => { const id = e.target.value, quien = personas.find((x) => x.id === id)?.nombre; hacer(() => editarCelda("proyectos", p.id, "responsableId", id || null), quien ? `${quien} responde por ${p.codigo}.` : `${p.codigo} quedó sin responsable.`); }}><option value="">Sin asignar</option>{p.responsable_id && !personas.some((x) => x.id === p.responsable_id) && <option value={p.responsable_id}>{p.responsable}</option>}{personas.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select> : p.responsable ?? "Sin asignar"}</dd></dl>
    <div className="lado-acciones">
      {mueve && sigue && <button type="button" className="boton de-area" disabled={ocupado} onClick={() => (abiertas ? setDuda(true) : avanzar())}>{va < 0 ? `Empezar ${sigue.nombre}` : `Pasar a ${sigue.nombre}`}</button>}
      {mueve && !sigue && p.fases.length > 0 && <button type="button" className="boton de-area" disabled={ocupado} onClick={() => setDuda(true)}>Terminar proyecto</button>}
      <Link className="boton" href={`/proyectos/${p.id}`}>Abrir proyecto</Link>
      {mueve && previa && <button type="button" className="boton texto chico" disabled={ocupado} onClick={() => hacer(() => cambiarFase(p.id, previa.id), `${p.codigo} volvió a ${previa.nombre}.`)}>Volver a {previa.nombre}</button>}
    </div>
    {duda && <DialogoAbierto titulo={sigue ? `Pasar a ${sigue.nombre}` : "Terminar proyecto"} cerrar={() => setDuda(false)}><p>{sigue ? `${abiertas === 1 ? "Queda 1 tarea abierta" : `Quedan ${abiertas} tareas abiertas`} en ${fase!.nombre}. ${abiertas === 1 ? "Seguirá abierta" : "Seguirán abiertas"} en el plan de trabajo.` : `${p.codigo} saldrá de la obra y quedará entre los proyectos terminados. Puedes reabrirlo desde la tabla.`}</p><div className="acciones dialogo-pie"><button type="button" className="boton de-area" onClick={sigue ? avanzar : terminar}>{sigue ? "Pasar de fase" : "Terminar proyecto"}</button></div></DialogoAbierto>}
  </aside>;
}
