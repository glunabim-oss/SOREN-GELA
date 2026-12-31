"use client";
import Link from "next/link";
import { type PointerEvent, useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { etiqueta, siguientes } from "@/dominio/estados";
import { formatearFecha } from "@/dominio/fechas";
import type { OportunidadRio, Rio as Datos } from "@/modulos/comercial";
import { CamposAdjudicar, type DatosAdjudicar } from "@/ui/adjudicar";
import { Campo, Dialogo, DialogoAbierto, Formulario, sinRespuesta, useAvisar } from "@/ui/cliente";
import type { Resultado } from "@/web/ejecutar";
import { adjudicarPresupuesto, enviarPresupuesto, moverOportunidad, perderOportunidad, seguir } from "@/web/acciones/comercial";
import { editarCelda } from "@/web/acciones/tableros";
import { FIGURA, modeloDe } from "@/ui/escena";
import { v } from "@/ui/escena/estilo";
import type { Cierres } from "@/modulos/panorama";

type O = OportunidadRio;
const FILTROS = {
  todas: { t: "Todas", es: (_: O) => true },
  atrasadas: { t: "Seguimiento atrasado", es: (o: O) => o.atrasada },
  sinpaso: { t: "Sin próximo paso", es: (o: O) => !o.paso },
  licitaciones: { t: "Licitaciones", es: (o: O) => o.esLicitacion },
  sinmonto: { t: "Sin presupuesto", es: (o: O) => !o.presupuesto },
};
type Filtro = keyof typeof FILTROS;
/** Más burbujas que estas por etapa no se leen: el resto queda a un toque, en la tabla. */
const CABEN = 8;
const detalle = (id: string) => `/comercial/oportunidades?elemento=${id}`;

interface Props { datos: Datos; cierres: Cierres; edita: boolean; adjudica: Pick<DatosAdjudicar, "gente" | "plantillas"> | null; personas: { id: string; nombre: string }[]; elegida?: string; filtro?: string }
export function Rio({ datos, cierres, edita, adjudica, personas, elegida, filtro }: Props) {
  const [fil, setFil] = useState<Filtro>(filtro && Object.hasOwn(FILTROS, filtro) ? (filtro as Filtro) : "todas");
  const [sel, setSel] = useState(elegida ?? null), [pide, setPide] = useState<{ que: "enviar" | "perder" | "ganar"; o: O } | null>(null);
  const [ocupado, iniciar] = useTransition(), avisar = useAvisar(), lado = useRef<HTMLElement>(null);
  // La burbuja queda en su etapa nueva mientras el servidor responde; si la rechaza, vuelve sola.
  const [todas, adelantar] = useOptimistic(datos.oportunidades, (l: O[], m: { id: string; estado: string }) => l.map((o) => (o.id === m.id ? { ...o, estado: m.estado } : o)));
  const o = todas.find((x) => x.id === sel);
  const anotar = (s: string | null, f: Filtro) => { const q = new URLSearchParams(); if (f !== "todas") q.set("filtro", f); if (s) q.set("oportunidad", s); history.replaceState(null, "", q.size ? `?${q}` : location.pathname); };
  const elegir = (id: string | null) => { setSel(id); anotar(id, fil); if (id && matchMedia("(max-width: 860px)").matches) requestAnimationFrame(() => lado.current?.scrollIntoView({ behavior: "smooth", block: "start" })); };
  const filtrar = (f: Filtro) => { setFil(f); anotar(sel, f); };
  const hacer = (accion: () => Promise<Resultado>, listo: string, cambio?: { id: string; estado: string }) => iniciar(async () => {
    if (cambio) adelantar(cambio);
    try { const r = await accion(); avisar(r.ok ? listo : r.error, !r.ok); } catch (e) { avisar(sinRespuesta(e, "No hubo respuesta del servidor. La oportunidad no cambió."), true); }
  });
  /** Lleva la oportunidad a otra etapa con las reglas de siempre. Lo que exige un dato o cierra algo se pregunta antes. */
  const mover = (x: O, a: string) => {
    if (a === x.estado) return;
    if (a === "ganada") {
      if (x.estado !== "pre_cierre" || x.presupuesto?.estado !== "aprobado") return avisar(`${x.nombre} se gana cuando su presupuesto está aprobado. Apruébalo en su detalle, con el documento aceptado por el cliente.`, true);
      if (!adjudica) return avisar("Adjudicar crea el proyecto y sus cuotas, y tu cuenta no tiene ese permiso. Pídelo a Dirección o a quien administra SOREN.", true);
      return setPide({ que: "ganar", o: x });
    }
    if (a === "perdida") return setPide({ que: "perder", o: x });
    if (!siguientes("oportunidad", x.estado).includes(a)) return avisar(`De «${etiqueta(x.estado)}» se pasa a ${siguientes("oportunidad", x.estado).filter((e) => e !== "perdida").map((e) => `«${etiqueta(e)}»`).join(" o ")}.`, true);
    if (a === "propuesta_enviada" && x.presupuesto?.estado === "borrador") return setPide({ que: "enviar", o: x });
    hacer(() => moverOportunidad(x.id, a), `${x.nombre} pasó a ${etiqueta(a)}.`, { id: x.id, estado: a });
  };
  const { arrastrada, sobre, tomar } = useArrastre(edita, (id, a) => { const x = todas.find((y) => y.id === id); if (x) mover(x, a); }), enVuelo = todas.find((x) => x.id === arrastrada?.id);
  const admite = (e: string) => !enVuelo || e === enVuelo.estado || (e === "ganada" ? enVuelo.estado === "pre_cierre" : siguientes("oportunidad", enVuelo.estado).includes(e));
  const total = datos.oportunidades.length;

  return <div className="escena">
    <div className="escena-campo">
      <div className="escena-filtros"><div role="group" aria-label="Filtrar oportunidades">{(Object.keys(FILTROS) as Filtro[]).map((k) => { const c = todas.filter(FILTROS[k].es).length; return (k === "todas" || c > 0 || k === fil) && <button key={k} type="button" className="chip" aria-pressed={fil === k} onClick={() => filtrar(k)}>{FILTROS[k].t} {c}</button>; })}</div>
        {edita && total > 0 && <p className="menor tenue"><span className="con-cursor">Arrastra una burbuja para avanzarla</span><span className="con-dedo">Toca una burbuja para avanzarla</span></p>}</div>
      <div className="rio" data-arrastrando={!!arrastrada} aria-busy={ocupado}>
        <svg viewBox="0 0 1000 600" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="agua" gradientUnits="userSpaceOnUse" x1="0" x2="1000" y1="0" y2="0"><stop className="agua-1" /><stop className="agua-2" offset=".5" /><stop className="agua-3" offset="1" /></linearGradient></defs>{CAUCE.map((d, i) => <g key={d}><path className="hilo" d={d} /><path className="corriente" d={d} pathLength={100} style={v({ "--i": i })} /></g>)}</svg>
        {datos.etapas.map((e, i) => { const suyas = todas.filter((x) => x.estado === e.id && FILTROS[fil].es(x)).sort((p, q) => Number(q.id === sel) - Number(p.id === sel) || Number(q.atrasada) - Number(p.atrasada) || q.peso - p.peso), ver = suyas.slice(0, CABEN).sort((p, q) => q.peso - p.peso);
          return <section key={e.id} className="tramo" data-etapa={e.id} data-sobre={sobre === e.id} data-admite={admite(e.id)} style={v({ "--n": Math.max(1, ver.length) })}>
            <header><h2>{etiqueta(e.id)}</h2><small>{e.n ? `${e.n}${e.neto.length ? ` por ${e.neto.join(" y ")}` : e.n === 1 ? " oportunidad" : " oportunidades"}` : "Vacía"}</small></header>
            <div className="bolas" data-muchas={ver.length > 3}>{ver.map((x) => <button key={x.id} type="button" className="bola" data-e={i} data-id={x.id} data-hueca={!x.presupuesto} data-ida={arrastrada?.id === x.id} aria-pressed={x.id === sel} style={v({ "--peso": Math.sqrt(x.peso).toFixed(3) })} onPointerDown={(ev) => tomar(ev, x.id)} onClick={() => elegir(x.id === sel ? null : x.id)} title={`${x.nombre} · ${x.cliente}`}><Contenido o={x} /></button>)}
              {suyas.length > CABEN && <Link className="bola-resto" href={`/comercial/oportunidades?estado=${e.id}`}>{suyas.length - CABEN} más en la tabla</Link>}</div>
          </section>; })}
        <section className="meta" data-etapa="ganada" data-sobre={sobre === "ganada"} data-admite={admite("ganada")}><Link href="/comercial/oportunidades?estado=ganada" draggable={false}><img src={FIGURA.torre} alt="" draggable={false} /><h2>Ganado</h2>{cierres.ganadas > 0 && <p>{cierres.ganadas} este año{cierres.ganado.length > 0 && <><br /><b>{cierres.ganado.join(" y ")}</b></>}</p>}{arrastrada && <p>Suelta aquí y nace el proyecto</p>}</Link></section>
        <section className="orilla" data-etapa="perdida" data-sobre={sobre === "perdida"}><Link href="/comercial/oportunidades?estado=perdida" draggable={false}><i aria-hidden="true" /><h2>Perdido</h2>{cierres.perdidas > 0 && <p>{cierres.perdidas} este año{cierres.perdido.length > 0 && <><br /><b>{cierres.perdido.join(" y ")}</b></>}</p>}</Link></section>
      </div>
      {!total && <p className="rio-vacio">Todavía no hay oportunidades abiertas. {edita && <Link href="/crear/oportunidad" scroll={false}>Crear la primera</Link>}</p>}
    </div>
    <aside className="escena-lado" ref={lado} aria-label={o ? "Oportunidad elegida" : "Próximos pasos"} aria-busy={ocupado}>
      {o ? <Ficha key={o.id} o={o} edita={edita} adjudica={!!adjudica} personas={personas} ocupado={ocupado} mover={mover} cerrar={() => elegir(null)} responsable={(id, quien) => hacer(() => editarCelda("oportunidades", o.id, "responsableId", id), quien ? `${quien} responde por ${o.nombre}.` : `${o.nombre} quedó sin responsable.`)} />
        : <Pasos lista={todas.filter(FILTROS[fil].es)} elegir={elegir} cierres={cierres} />}
    </aside>
    {arrastrada && enVuelo && createPortal(<div className="bola volando" data-e={datos.etapas.findIndex((e) => e.id === enVuelo.estado)} data-hueca={!enVuelo.presupuesto} aria-hidden="true" style={{ left: arrastrada.x, top: arrastrada.y, width: arrastrada.lado, height: arrastrada.lado }}><Contenido o={enVuelo} /></div>, document.body)}
    {pide?.que === "enviar" && <DialogoAbierto titulo="Pasar a Propuesta enviada" cerrar={() => setPide(null)}><p>El presupuesto v{pide.o.presupuesto!.version} por {pide.o.presupuesto!.neto} neto quedará marcado como enviado y ya no se podrá editar. Un cambio posterior será una versión nueva.</p><div className="acciones dialogo-pie"><button type="button" className="boton de-area" onClick={() => { const x = pide.o; setPide(null); hacer(() => enviarPresupuesto(x.presupuesto!.id), `${x.nombre} pasó a Propuesta enviada.`, { id: x.id, estado: "propuesta_enviada" }); }}>Marcar como enviado</button></div></DialogoAbierto>}
    {pide?.que === "perder" && <DialogoAbierto titulo={`Cerrar «${pide.o.nombre}» como perdida`} cerrar={() => setPide(null)}><Formulario accion={perderOportunidad.bind(null, pide.o.id)} enviar="Cerrar como perdida" riesgo><Campo nombre="motivoPerdida" etiqueta="Motivo de la pérdida" tipo="textarea" ayuda="Ayuda a entender qué ajustar en las próximas propuestas." /></Formulario></DialogoAbierto>}
    {pide?.que === "ganar" && adjudica && <DialogoAbierto titulo="Adjudicar y crear proyecto" cerrar={() => setPide(null)}><Formulario accion={adjudicarPresupuesto.bind(null, pide.o.presupuesto!.id)} enviar="Crear proyecto"><input type="hidden" name="$obra" value="on" /><CamposAdjudicar d={{ ...adjudica, cuotas: pide.o.presupuesto!.cuotas, total: pide.o.presupuesto!.total, nombre: pide.o.nombre, tipo: pide.o.tipo, responsableId: pide.o.responsableId }} /></Formulario></DialogoAbierto>}
  </div>;
}
/** Los hilos del río: entran abiertos por la izquierda y se juntan al llegar a «Ganado». */
const CAUCE = Array.from({ length: 13 }, (_, i) => { const u = i / 12 - 0.5, y = (k: number) => (300 + u * 600 * (1 - k * k * (3 - 2 * k) * 0.86) - 60 * k * k).toFixed(0); return `M0 ${y(0)}C120 ${y(0.06)} 190 ${y(0.2)} 300 ${y(0.32)}S520 ${y(0.6)} 640 ${y(0.74)}S880 ${y(0.96)} 1000 ${y(1)}`; });
const Contenido = ({ o }: { o: O }) => <><img src={modeloDe(o.id)} alt="" draggable={false} /><span>{o.nombre}</span>{o.presupuesto ? <b>{o.presupuesto.netoCorto}</b> : <small>Sin monto</small>}{o.atrasada && <><u aria-hidden="true">!</u><span className="oculto">, seguimiento atrasado</span></>}</>;

/** Arrastre con cursor o lápiz. Con el dedo se desplaza la pantalla: ahí se avanza desde la ficha. */
function useArrastre(activo: boolean, soltar: (id: string, etapa: string) => void) {
  const [arrastrada, setArrastrada] = useState<{ id: string; x: number; y: number; lado: number } | null>(null), [sobre, setSobre] = useState<string | null>(null);
  const alSoltar = useRef(soltar), quitar = useRef<(() => void) | null>(null);
  useEffect(() => { alSoltar.current = soltar; });
  useEffect(() => () => quitar.current?.(), []);
  const tomar = (e: PointerEvent<HTMLButtonElement>, id: string) => {
    if (!activo || e.button || e.pointerType === "touch") return;
    const n = e.currentTarget, r = n.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY;
    let mueve = false;
    const etapa = (ev: globalThis.PointerEvent) => document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>("[data-etapa]")?.dataset.etapa ?? null;
    const mover = (ev: globalThis.PointerEvent) => {
      if (!mueve && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return;
      mueve = true;
      setArrastrada({ id, x: r.left + ev.clientX - x0, y: r.top + ev.clientY - y0, lado: r.width });
      setSobre(etapa(ev));
    };
    const fin = (ev?: globalThis.PointerEvent) => {
      quitar.current?.();
      if (!mueve) return;
      // El navegador manda un clic al soltar: ese no debe elegir la burbuja.
      const tragar = (c: Event) => { c.stopPropagation(); c.preventDefault(); };
      addEventListener("click", tragar, { capture: true, once: true });
      setTimeout(() => removeEventListener("click", tragar, { capture: true }));
      const a = ev && etapa(ev);
      setArrastrada(null);
      setSobre(null);
      if (a) alSoltar.current(id, a);
    };
    const cancelar = () => fin(), tecla = (k: KeyboardEvent) => k.key === "Escape" && fin();
    quitar.current = () => { removeEventListener("pointermove", mover); removeEventListener("pointerup", fin); removeEventListener("pointercancel", cancelar); removeEventListener("keydown", tecla); quitar.current = null; };
    addEventListener("pointermove", mover); addEventListener("pointerup", fin); addEventListener("pointercancel", cancelar); addEventListener("keydown", tecla);
  };
  return { arrastrada, sobre, tomar };
}

function Pasos({ lista, elegir, cierres: c }: { lista: O[]; elegir: (id: string) => void; cierres: Cierres }) {
  const con = lista.filter((o) => o.paso).sort((a, b) => (a.fechaPaso ?? "9").localeCompare(b.fechaPaso ?? "9")), sin = lista.length - con.length;
  return <>{c.ganadas + c.perdidas > 0 && <div><h2>Ganado y perdido</h2><p className="menor tenue">Lo cerrado este año</p><Parte t="De los proyectos" x={c.delConteo} />{c.delDinero && <Parte t={`Del dinero, en ${c.delDinero.moneda}`} x={c.delDinero.razon} />}</div>}
    <div><h2>Próximos pasos</h2><p className="menor tenue">Lo último acordado con cada cliente, por fecha.</p></div>
    {con.length ? <ul className="pasos">{con.slice(0, 30).map((o) => <li key={o.id}><button type="button" onClick={() => elegir(o.id)}><b>{o.paso}</b><span><span>{o.nombre}, {o.cliente}</span><span className={o.atrasada ? "peligro nowrap" : "nowrap"}>{o.fechaPaso ? formatearFecha(o.fechaPaso) : "Sin fecha"}</span></span></button></li>)}</ul> : <p className="tenue">Ninguna oportunidad tiene un próximo paso. Elige una y registra su seguimiento.</p>}
    {sin > 0 && con.length > 0 && <p className="menor tenue">{sin === 1 ? "1 oportunidad no tiene" : `${sin} oportunidades no tienen`} próximo paso.</p>}</>;
}
const Parte = ({ t, x }: { t: string; x: number }) => <div className="parte-ganada"><p><span>{t}</span><b>{Math.round(x * 100)} % ganado</b></p><i style={v({ "--p": `${(x * 100).toFixed(1)}%` })} /></div>;

function Ficha({ o, edita, adjudica, personas, ocupado, mover, cerrar, responsable }: { o: O; edita: boolean; adjudica: boolean; personas: Props["personas"]; ocupado: boolean; mover: (o: O, a: string) => void; cerrar: () => void; responsable: (id: string | null, quien?: string) => void }) {
  const p = o.presupuesto, orden = ["nueva", "en_estudio", "propuesta_enviada", "pre_cierre"], i = orden.indexOf(o.estado), sigue = orden[i + 1], previa = siguientes("oportunidad", o.estado).find((e) => orden.indexOf(e) >= 0 && orden.indexOf(e) < i);
  // En pre-cierre, lo que falta depende del presupuesto.
  const cierre = o.estado === "pre_cierre" && (p?.estado === "aprobado" ? (adjudica ? "ganar" : "esperar") : "aprobar");
  return <><div aria-live="polite"><h2>{o.nombre}</h2><p className="menor tenue">{o.cliente}{o.esLicitacion && " · Licitación"}</p></div>
    <ol className="avance-rio" aria-label={`Etapa: ${etiqueta(o.estado)}`}>{orden.map((e, k) => <li key={e} data-e={k < i ? "hecha" : k === i ? "actual" : "falta"}><span>{etiqueta(e)}</span></li>)}</ol>
    <dl className="datos-lado"><dt>Neto</dt><dd>{p ? <>{p.neto}<small>Presupuesto v{p.version}, {etiqueta(p.estado).toLowerCase()}</small></> : "Sin presupuesto"}</dd>
      <dt>Próximo paso</dt><dd>{o.paso ?? "Sin registrar"}{o.paso && <small className={o.atrasada ? "peligro" : undefined}>{o.fechaPaso ? `${formatearFecha(o.fechaPaso)}${o.atrasada ? ", atrasado" : ""}` : "Sin fecha"}</small>}</dd>
      <dt>Cierre estimado</dt><dd>{formatearFecha(o.cierreEstimado)}</dd>
      <dt><label htmlFor="responsable-rio">Responsable</label></dt><dd>{edita ? <select id="responsable-rio" value={o.responsableId ?? ""} disabled={ocupado} onChange={(e) => responsable(e.target.value || null, personas.find((x) => x.id === e.target.value)?.nombre)}><option value="">Sin asignar</option>{o.responsableId && !personas.some((x) => x.id === o.responsableId) && <option value={o.responsableId}>{o.responsable}</option>}{personas.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select> : o.responsable ?? "Sin asignar"}</dd></dl>
    <div className="lado-acciones">
      {edita && sigue && <button type="button" className="boton de-area" disabled={ocupado} onClick={() => mover(o, sigue)}>Pasar a {etiqueta(sigue)}</button>}
      {cierre === "ganar" && <button type="button" className="boton de-area" onClick={() => mover(o, "ganada")}>Adjudicar y crear proyecto</button>}
      {cierre === "esperar" && <p className="nota-frio">Presupuesto aprobado. Falta que Dirección o quien administra lo adjudique.</p>}
      {cierre === "aprobar" && (p ? <Link className="boton de-area" href={detalle(o.id)}>Aprobar presupuesto</Link> : <Link className="boton de-area" href={`/crear/presupuesto?oportunidad=${o.id}`} scroll={false}>Preparar presupuesto</Link>)}
      {edita && <Dialogo boton="Registrar seguimiento"><Formulario accion={seguir.bind(null, o.id)} enviar="Registrar"><Campo nombre="detalle" etiqueta="Qué se conversó" tipo="textarea" /><div className="par"><Campo nombre="proximaAccion" etiqueta="Próxima acción" /><Campo nombre="proximaFecha" etiqueta="Fecha" tipo="date" /></div></Formulario></Dialogo>}
      {edita && !p && cierre !== "aprobar" && <Link className="boton" href={`/crear/presupuesto?oportunidad=${o.id}`} scroll={false}>Preparar presupuesto</Link>}
      <Link className="boton" href={detalle(o.id)}>Abrir detalle</Link>
      {edita && <div className="lado-menor">{previa && <button type="button" className="boton texto chico" disabled={ocupado} onClick={() => mover(o, previa)}>Volver a {etiqueta(previa)}</button>}<button type="button" className="boton texto chico" disabled={ocupado} onClick={() => mover(o, "perdida")}>Marcar perdida</button></div>}
      <button type="button" className="boton texto chico" onClick={cerrar}>Ver próximos pasos</button>
    </div></>;
}
