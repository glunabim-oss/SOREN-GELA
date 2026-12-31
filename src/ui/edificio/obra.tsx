"use client";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { formatearFecha, sumarDias } from "@/dominio/fechas";
import type { ProyectoObra } from "@/modulos/operaciones";
import { DialogoAbierto, sinRespuesta, useAvisar } from "@/ui/cliente";
import type { Resultado } from "@/web/ejecutar";
import { cambiarFase } from "@/web/acciones/operaciones";
import { editarCelda } from "@/web/acciones/tableros";
import { fachadaDe, NIVEL } from "@/ui/escena";
import { v } from "@/ui/escena/estilo";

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
  const F = filtros(hoy), [fil, setFil] = useState<Filtro>(filtro && Object.hasOwn(F, filtro) ? (filtro as Filtro) : "todos"), [porId, setPorId] = useState(false);
  const [sel, setSel] = useState(!nace && elegido && proyectos.some((p) => p.id === elegido) ? elegido : null), p = proyectos.find((x) => x.id === sel), volver = useRef<string | null>(null);
  // Lo elegido queda en la dirección: recargar o compartir el enlace abre lo mismo.
  const anotar = (s: string | null, f: Filtro) => { const q = new URLSearchParams(); if (f !== "todos") q.set("filtro", f); if (s) q.set("proyecto", s); history.replaceState(null, "", q.size ? `?${q}` : location.pathname); };
  const elegir = (id: string | null) => { volver.current = id ? null : sel; setSel(id); anotar(id, fil); };
  const filtrar = (f: Filtro) => { setFil(f); setSel(null); anotar(null, f); };
  // La caída del proyecto recién creado se ve una vez: al recargar ya está en su lugar.
  useEffect(() => { if (nace) { history.replaceState(null, "", location.pathname); document.getElementById(`torre-${elegido}`)?.scrollIntoView({ block: "center" }); } }, [nace, elegido]);
  // Al volver a la obra, el foco queda en la torre que se estaba mirando.
  useEffect(() => { if (!sel && volver.current) document.getElementById(`torre-${volver.current}`)?.focus(); }, [sel]);
  const l = [...proyectos].sort((a, b) => Number(F[fil].es(b)) - Number(F[fil].es(a)) || (porId ? 0 : Number(a.estado === "congelado") - Number(b.estado === "congelado") || actual(b) - actual(a)) || a.codigo.localeCompare(b.codigo, "es", { numeric: true }));
  if (p) return <div className="escena"><div className="escena-campo"><button type="button" className="boton chico volver-obra" onClick={() => elegir(null)}>← Volver a la obra</button><Separada key={p.id} p={p} /></div><Ficha key={p.id} p={p} hoy={hoy} edita={edita} personas={personas} /></div>;
  return <div className="escena sin-lado"><div className="escena-campo">
    <div className="escena-filtros"><div role="group" aria-label="Destacar proyectos">{(Object.keys(F) as Filtro[]).map((k) => { const c = proyectos.filter(F[k].es).length; return (k === "todos" || c > 0 || k === fil) && <button key={k} type="button" className="chip" aria-pressed={fil === k} onClick={() => filtrar(k)}>{F[k].t} {c}</button>; })}</div>
      <div className="segmentos" role="group" aria-label="Ordenar"><button type="button" aria-pressed={!porId} onClick={() => setPorId(false)}>Por fase</button><button type="button" aria-pressed={porId} onClick={() => setPorId(true)}>Por ID</button></div></div>
    <ul className="obra" data-filas={l.length <= 9 ? 1 : 2} style={v({ "--cols": l.length <= 9 ? Math.max(4, l.length) : Math.min(10, Math.ceil(l.length / 2)), "--alto": alto(Math.max(4, ...l.map((x) => x.fases.length))) })}>{l.map((x) => <li key={x.id}><button type="button" id={`torre-${x.id}`} className={nace && x.id === elegido ? "torre nace" : "torre"} data-apagada={!F[fil].es(x)} data-frio={x.estado === "congelado"} onClick={() => elegir(x.id)} title={`${x.codigo} · ${x.nombre}`}>
      <Torre p={x} /><span className="torre-texto"><b>{x.nombre}</b><span className={x.atraso ? "peligro" : undefined}>{motivo(x, hoy)}</span><span className="oculto">, {x.codigo}, {x.fases[actual(x)]?.nombre ?? "sin fase"}</span></span></button></li>)}</ul>
  </div></div>;
}
/** Bajo cada torre va su ID, salvo que haya algo que atender. */
function motivo(p: ProyectoObra, hoy: string) {
  if (p.estado === "congelado") return "Congelado";
  if (p.termino_previsto && p.termino_previsto < hoy) return `Venció hace ${n(dias(p.termino_previsto, hoy), "día")}`;
  if (p.atrasadas) return n(p.atrasadas, "tarea atrasada", "tareas atrasadas");
  return p.codigo;
}
/** Medidas del dibujo de un nivel, en sus propias unidades. */
const NIV = 30.6, alto = (niveles: number) => Math.round((Math.max(1, niveles) - 1) * NIV + 128);
/** Un nivel por fase: terminado, en construcción o solo estructura. La grúa trabaja en la fase actual. */
function Torre({ p }: { p: ProyectoObra }) {
  const va = actual(p), f = fachadaDe(p.id), total = p.fases.length;
  return <span className="torre-dibujo" aria-hidden="true" style={v({ "--niveles": Math.max(1, total) })}><img className="nivel terreno" src={NIVEL.terreno} alt="" />
    {va >= 0 && p.estado !== "congelado" && <img key={`g${va}`} className="grua" src={NIVEL.grua} alt="" style={v({ "--i": va })} />}
    {(total ? p.fases : []).map((x, i) => { const e = i < va ? "hecha" : i === va ? "actual" : "falta"; return <img key={`${x.id}-${e}`} className="nivel" data-e={e} src={e === "hecha" ? (i ? NIVEL.hecho[f] : NIVEL.base[f]) : e === "actual" ? NIVEL.actual : NIVEL.falta} alt="" loading="lazy" style={v({ "--i": i })} />; })}</span>;
}
/** El proyecto elegido, con sus pisos separados y el nombre de cada fase al lado. */
function Separada({ p }: { p: ProyectoObra }) {
  const va = actual(p);
  if (!p.fases.length) return <div className="separada vacia"><Torre p={p} /><p className="tenue">Este proyecto no tiene fases. <Link href={`/proyectos/${p.id}/plan`}>Aplica una plantilla desde su plan de trabajo</Link>.</p></div>;
  return <div className="separada" style={v({ "--niveles": p.fases.length })}><Torre p={p} /><ol reversed>{p.fases.map((f, i) => { const faltan = f.total - f.completadas, por = f.total ? Math.round((f.completadas / f.total) * 100) : 0; return <li key={f.id} data-e={i < va ? "hecha" : i === va ? "actual" : "falta"} style={v({ "--i": i, "--p": `${por}%` })}><b>{f.nombre}{i === va && f.total > 0 && <i aria-hidden="true" />}</b><span>{i < va ? (faltan ? `${faltan} sin cerrar` : "Lista") : i === va ? (f.total ? `${f.completadas} de ${n(f.total, "tarea")}` : "En curso") : f.total ? n(f.total, "tarea") : ""}</span></li>; }).reverse()}</ol></div>;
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
    <dl className="datos-lado"><dt>Término</dt><dd className={quedan !== null && quedan < 0 && !frio ? "peligro" : undefined}>{quedan === null ? "Sin fecha" : <>{formatearFecha(p.termino_previsto)}<small>{quedan < 0 ? `venció hace ${n(-quedan, "día")}` : quedan === 0 ? "termina hoy" : `${quedan === 1 ? "queda" : "quedan"} ${n(quedan, "día")}`}</small></>}</dd>
      <dt>Tareas atrasadas</dt><dd className={p.atrasadas ? "peligro" : undefined}>{p.atrasadas || "Ninguna"}</dd>
      <dt><label htmlFor="responsable-obra">Responsable</label></dt><dd>{edita ? <select id="responsable-obra" value={p.responsable_id ?? ""} disabled={ocupado} onChange={(e) => { const id = e.target.value, quien = personas.find((x) => x.id === id)?.nombre; hacer(() => editarCelda("proyectos", p.id, "responsableId", id || null), quien ? `${quien} responde por ${p.codigo}.` : `${p.codigo} quedó sin responsable.`); }}><option value="">Sin asignar</option>{p.responsable_id && !personas.some((x) => x.id === p.responsable_id) && <option value={p.responsable_id}>{p.responsable}</option>}{personas.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select> : p.responsable ?? "Sin asignar"}</dd></dl>
    <div className="lado-acciones">
      {mueve && sigue && <button type="button" className="boton de-area" disabled={ocupado} onClick={() => (abiertas ? setDuda(true) : avanzar())}>{va < 0 ? `Empezar ${sigue.nombre}` : `Pasar a ${sigue.nombre}`}</button>}
      {mueve && !sigue && p.fases.length > 0 && <button type="button" className="boton de-area" disabled={ocupado} onClick={() => setDuda(true)}>Terminar proyecto</button>}
      <Link className="boton" href={`/proyectos/${p.id}`}>Abrir proyecto</Link>
      {edita && <div className="lado-menor"><Link href={`/crear/tarea?proyecto=${p.id}`} scroll={false}>Agregar tarea</Link><Link href={`/crear/entregable?proyecto=${p.id}`} scroll={false}>Agregar entregable</Link></div>}
      {mueve && previa && <button type="button" className="boton texto chico" disabled={ocupado} onClick={() => hacer(() => cambiarFase(p.id, previa.id), `${p.codigo} volvió a ${previa.nombre}.`)}>Volver a {previa.nombre}</button>}
    </div>
    {duda && <DialogoAbierto titulo={sigue ? `Pasar a ${sigue.nombre}` : "Terminar proyecto"} cerrar={() => setDuda(false)}><p>{sigue ? `${abiertas === 1 ? "Queda 1 tarea abierta" : `Quedan ${abiertas} tareas abiertas`} en ${fase!.nombre}. ${abiertas === 1 ? "Seguirá abierta" : "Seguirán abiertas"} en el plan de trabajo.` : `${p.codigo} saldrá de la obra y quedará entre los proyectos terminados. Puedes reabrirlo desde la tabla.`}</p><div className="acciones dialogo-pie"><button type="button" className="boton de-area" onClick={sigue ? avanzar : terminar}>{sigue ? "Pasar de fase" : "Terminar proyecto"}</button></div></DialogoAbierto>}
  </aside>;
}
