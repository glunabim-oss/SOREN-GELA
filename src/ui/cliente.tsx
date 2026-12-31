"use client";
import Link from "next/link";
import { unstable_isUnrecognizedActionError as accionDeOtraVersion, usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, useSyncExternalStore, useTransition, type ReactNode } from "react";
import { type Borrador, claveDe, guardar as guardarBorrador, leerCampos, olvidar, pendiente, reponer } from "@/ui/borrador";
import { Dibujo } from "@/ui/marca";
import { useInstalada } from "@/ui/version";
import { calcularPresupuesto, planificarCuotas } from "@/dominio/cuotas";
import { aTexto, formatear, leerNumeroLocal, sumaPorcentajes, type Moneda } from "@/dominio/dinero";
import type { Resultado } from "@/web/ejecutar";

type Accion = (f: FormData) => Promise<Resultado>;

/* ---------- Avisos ---------- */
const CtxAvisos = createContext<(texto: string, mal?: boolean) => void>(() => {});
export function Avisos({ children }: { children: ReactNode }) {
  const [lista, setLista] = useState<{ id: number; texto: string; mal?: boolean }[]>([]);
  const n = useRef(0);
  const avisar = useCallback((texto: string, mal?: boolean) => {
    const id = ++n.current;
    setLista((l) => [...l, { id, texto, mal }]);
    setTimeout(() => setLista((l) => l.filter((x) => x.id !== id)), mal ? 9000 : 4500);
  }, []);
  return <CtxAvisos value={avisar}>{children}<div className="avisos" role="status" aria-live="polite">{lista.map((a) => <div key={a.id} className={a.mal ? "mal" : ""}>{a.texto}</div>)}</div></CtxAvisos>;
}

export const useAvisar = () => useContext(CtxAvisos);

/* ---------- Navegación ---------- */
export interface Enlace { ruta: string; texto: string; panel?: boolean; hijos?: Enlace[] }
const Signo = ({ panel }: { panel?: boolean }) => <svg className="signo" viewBox="0 0 16 16" aria-hidden="true">{panel ? <path d="M3 13V8M8 13V3M13 13V6" /> : <path d="M2.500 3.500h11v9h-11zM2.500 6.500h11M6.500 6.500v6" />}</svg>;
const CARPETAS = [["en_desarrollo", "En desarrollo"], ["congelado", "Congelados"], ["terminado", "Terminados"]] as const;
/** Áreas con sus tableros y, bajo Operaciones, una carpeta por estado con el tablero de cada proyecto. */
export function Navegacion({ enlaces, proyectos, pie }: { enlaces: Enlace[]; proyectos: { id: string; codigo: string; nombre: string; estado: string }[]; pie: ReactNode }) {
  const ruta = usePathname();
  const [abierto, setAbierto] = useState(false);
  const [estado, setEstado] = useState<{ contraida?: boolean; cerradas: string[] }>({ cerradas: ["/configuracion", "congelado", "terminado"] });
  useEffect(() => setAbierto(false), [ruta]);
  useEffect(() => { try { const v = localStorage.getItem("soren:lateral"); if (v) setEstado(JSON.parse(v)); } catch { /* sin preferencias */ } }, []);
  const guardar = (n: typeof estado) => { setEstado(n); try { localStorage.setItem("soren:lateral", JSON.stringify(n)); } catch { /* almacenamiento bloqueado */ } };
  const alternar = (id: string) => guardar({ ...estado, cerradas: estado.cerradas.includes(id) ? estado.cerradas.filter((x) => x !== id) : [...estado.cerradas, id] });
  useEffect(() => {
    if (!abierto) return;
    const f = (e: KeyboardEvent) => e.key === "Escape" && setAbierto(false);
    addEventListener("keydown", f);
    return () => removeEventListener("keydown", f);
  }, [abierto]);
  const aqui = (r: string) => (ruta === r ? "page" as const : undefined);
  return <>
    <aside className="lateral" id="navegacion" data-abierto={abierto} data-contraida={!!estado.contraida}>
      <button type="button" className="contraer" aria-expanded={!estado.contraida} aria-label={estado.contraida ? "Mostrar los tableros" : "Contraer los tableros"} title={estado.contraida ? "Mostrar los tableros" : "Contraer los tableros"} onClick={() => guardar({ ...estado, contraida: !estado.contraida })}>‹</button>
      <nav className="nav" aria-label="Principal"><ul>{enlaces.map((e) => { const cerrada = estado.cerradas.includes(e.ruta); return <li key={e.ruta}>
        {e.hijos ? <button type="button" className="area" aria-expanded={!cerrada} onClick={() => alternar(e.ruta)}><Dibujo de={e.ruta} /><span>{e.texto}</span><i aria-hidden="true">›</i></button>
          : <Link className="area" href={e.ruta} aria-current={aqui(e.ruta)}><Dibujo de={e.ruta} /><span>{e.texto}</span></Link>}
        {e.hijos && !cerrada && <ul>{e.hijos.map((h) => <li key={h.ruta}><Link href={h.ruta} aria-current={aqui(h.ruta)}><Signo panel={h.panel} /><span>{h.texto}</span></Link></li>)}
          {e.ruta === "/operaciones" && CARPETAS.map(([c, t]) => { const l = proyectos.filter((p) => p.estado === c), ver = !estado.cerradas.includes(c); return l.length > 0 && <li key={c}><button type="button" className="carpeta" aria-expanded={ver} onClick={() => alternar(c)}><i aria-hidden="true">›</i><span>{t}</span><small>{l.length}</small></button>
            {ver && <ul>{l.map((p) => { const r = `/proyectos/${p.id}`; return <li key={p.id}><Link href={r} aria-current={ruta === r || ruta.startsWith(`${r}/`) ? "page" : undefined} title={`${p.codigo} · ${p.nombre}`}><Signo /><span>{p.codigo} · {p.nombre}</span></Link></li>; })}</ul>}</li>; })}</ul>}
      </li>; })}</ul></nav>
      <div className="lateral-pie">{pie}</div>
    </aside>
    <button type="button" className="boton principal menu-boton" aria-expanded={abierto} aria-controls="navegacion" onClick={() => setAbierto(!abierto)}>{abierto ? "Cerrar menú" : "Menú"}</button>
  </>;
}
export function Pestanas({ base, items }: { base: string; items: { ruta: string; texto: string }[] }) {
  const ruta = usePathname();
  const nav = useRef<HTMLElement>(null);
  // En pantallas angostas la pestaña activa puede quedar fuera de la vista.
  useEffect(() => { const n = nav.current, a = n?.querySelector<HTMLElement>("[aria-current=page]"); if (n && a) n.scrollLeft = a.offsetLeft - n.offsetLeft - 24; }, [ruta]);
  return <nav ref={nav} className="pestanas" aria-label="Secciones">{items.map((i) => { const r = base + i.ruta; return <Link key={r} href={r} aria-current={ruta === r ? "page" : undefined}>{i.texto}</Link>; })}</nav>;
}

/* ---------- Diálogo ---------- */
const CtxDialogo = createContext<(() => void) | null>(null);
export function Dialogo({ boton, titulo, clase = "boton", children }: { boton: string; titulo?: string; clase?: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const cerrar = useCallback(() => ref.current?.close(), []);
  return <>
    <button type="button" className={clase} onClick={() => ref.current?.showModal()}>{boton}</button>
    {/* El contenido sigue montado al cerrar: lo escrito no se pierde. */}
    <dialog ref={ref} aria-labelledby={id}><header><h2 id={id}>{titulo ?? boton}</h2><button type="button" className="boton chico" onClick={cerrar}>Cerrar</button></header><div><CtxDialogo value={cerrar}>{children}</CtxDialogo></div></dialog>
  </>;
}

/** El mismo diálogo, abierto desde código en vez de un botón. Al cerrarse se descarta. */
export function DialogoAbierto({ titulo, cerrar, children }: { titulo: string; cerrar: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog ref={ref} aria-labelledby={id} onClose={cerrar}><header><h2 id={id}>{titulo}</h2><button type="button" className="boton chico" onClick={cerrar}>Cerrar</button></header><div><CtxDialogo value={cerrar}>{children}</CtxDialogo></div></dialog>;
}

/* ---------- Formularios ---------- */
const CtxErrores = createContext<Record<string, string>>({});
const CtxBorrador = createContext<Borrador["valores"] | null>(null);
/** Las listas que se editan por filas viajan en un campo oculto: se reponen desde ahí. */
export function useFilasGuardadas<T>(nombre: string, poner: (filas: T[]) => void) {
  const v = useContext(CtxBorrador)?.[nombre]?.[0];
  useEffect(() => { if (v) try { poner(JSON.parse(v) as T[]); } catch { /* borrador ilegible */ } }, [v]);
}
const RECARGAR = "SOREN se actualizó mientras trabajabas y no se guardó nada. Recarga la página y vuelve a enviar: lo que escribiste se conserva.";
export const sinRespuesta = (e: unknown, otro: string) => { if (!accionDeOtraVersion(e)) return otro; dispatchEvent(new Event("soren:version")); return RECARGAR; };
const sinCambios = () => () => {};
/** Falso hasta que la página puede atender eventos: antes de eso el navegador enviaría el formulario por su cuenta. */
const useLista = () => useSyncExternalStore(sinCambios, () => true, () => false);
/** Envía sin recargar. Si hay error, los campos conservan lo escrito y el foco va al primero por corregir. */
export function Formulario({ accion, enviar = "Guardar", clase, riesgo, children, limpiar = true }: { accion: Accion; enviar?: string; clase?: string; riesgo?: boolean; children?: ReactNode; limpiar?: boolean }) {
  const [r, setR] = useState<Resultado | null>(null);
  const [ocupado, iniciar] = useTransition();
  const lista = useLista();
  const ref = useRef<HTMLFormElement>(null);
  const router = useRouter();
  const avisar = useContext(CtxAvisos);
  const cerrar = useContext(CtxDialogo);
  const { revision, usuario } = useInstalada();
  const clave = useRef(""), [recuperado, setRecuperado] = useState<Borrador["valores"] | null>(null), [vez, setVez] = useState(0);
  useEffect(() => {
    const f = ref.current;
    if (!f || !usuario) return;
    clave.current = claveDe(usuario, enviar, leerCampos(f));
    const b = pendiente(clave.current, revision);
    if (!b) return;
    setRecuperado(b.valores);
    // Algunos campos aparecen según el valor de otro: esos se completan en una segunda pasada.
    if (reponer(f, b.valores)) setTimeout(() => { if (ref.current) reponer(ref.current, b.valores); }, 50);
  }, [usuario, revision, enviar, vez]);
  // En el siguiente turno, cuando las listas por filas ya actualizaron su campo oculto.
  const conservar = () => void setTimeout(() => {
    if (!clave.current || !ref.current) return;
    const valores = leerCampos(ref.current);
    if (clave.current === claveDe(usuario, enviar, valores)) olvidar(clave.current); else guardarBorrador(clave.current, { revision, valores });
  });
  const errores = r && !r.ok ? (r.campos ?? {}) : {};
  useEffect(() => { if (r && !r.ok) ref.current?.querySelector<HTMLElement>("[aria-invalid=true], .error-general")?.focus(); }, [r]);
  const alEnviar = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (ocupado) return;
    const datos = new FormData(e.currentTarget);
    iniciar(async () => {
      let x: Resultado;
      try { x = await accion(datos); } catch (e) { x = { ok: false, error: sinRespuesta(e, "No hubo respuesta del servidor. Revisa tu conexión y vuelve a enviar: lo que escribiste sigue aquí.") }; }
      setR(x);
      if (!x.ok) return;
      olvidar(clave.current); setRecuperado(null);
      if (x.mensaje) avisar(x.mensaje);
      if (x.revelar) return;
      if (limpiar) ref.current?.reset();
      cerrar?.();
      if (x.ir) router.push(x.ir);
    });
  };
  const sueltos = r && !r.ok ? Object.entries(errores).filter(([k]) => !ref.current?.elements.namedItem(k)) : [];
  if (r?.ok && r.revelar) return <Revelado {...r.revelar} alCerrar={() => { const { ir } = r; setR(null); cerrar?.(); if (ir) router.push(ir); }} />;
  return <form ref={ref} className={clase ?? "formulario"} method="post" onSubmit={alEnviar} onInput={conservar} onClick={conservar} noValidate key={vez}><CtxErrores value={errores}><CtxBorrador value={recuperado}>
    {recuperado && <div className="recuperado" role="status">Recuperamos lo que habías escrito antes de la actualización. Revísalo antes de enviar.<button type="button" className="boton texto" onClick={() => { olvidar(clave.current); setRecuperado(null); setVez(vez + 1); }}>Descartar</button></div>}
    {children}
    {r && !r.ok && <div className="error-general" role="alert" tabIndex={-1}>{r.error}{sueltos.map(([k, v]) => <div key={k}>{v}</div>)}</div>}
    <div><button className={`boton ${riesgo ? "riesgo" : "principal"}`} disabled={ocupado || !lista}>{ocupado ? "Guardando…" : enviar}</button></div>
  </CtxBorrador></CtxErrores></form>;
}
function Revelado({ titulo, valor, nota, alCerrar }: { titulo: string; valor: string; nota: string; alCerrar: () => void }) {
  const [copiado, setCopiado] = useState(false);
  return <div className="formulario revelado" role="status"><h3>{titulo}</h3><div className="secreto"><code>{valor}</code><div><button type="button" className="boton chico" onClick={() => navigator.clipboard.writeText(valor).then(() => setCopiado(true))}>{copiado ? "Copiado" : "Copiar"}</button></div></div><p className="menor aviso">{nota}</p><div><button type="button" className="boton principal" onClick={alCerrar}>Ya lo guardé</button></div></div>;
}
interface PropsCampo { nombre: string; etiqueta: string; tipo?: "text" | "textarea" | "select" | "date" | "email" | "password" | "file" | "number" | "url"; valor?: string | null; opciones?: { v: string; t: string }[]; vacio?: string; ayuda?: string; placeholder?: string; modo?: "decimal" | "numeric"; autocompletar?: string; foco?: boolean }
export function Campo({ nombre, etiqueta, tipo = "text", valor, opciones, vacio, ayuda, placeholder, modo, autocompletar, foco }: PropsCampo) {
  const id = useId();
  const error = useContext(CtxErrores)[nombre];
  const p = { id, name: nombre, "aria-invalid": !!error, "aria-describedby": error || ayuda ? `${id}-d` : undefined };
  return <div className="campo"><label htmlFor={id}>{etiqueta}</label>
    {tipo === "textarea" ? <textarea {...p} defaultValue={valor ?? ""} placeholder={placeholder} />
      : tipo === "select" ? <select {...p} defaultValue={valor ?? ""}>{vacio !== undefined && <option value="">{vacio}</option>}{opciones?.map((o) => <option key={o.v} value={o.v}>{o.t}</option>)}</select>
      : tipo === "file" ? <input {...p} type="file" /> : <input {...p} type={tipo} defaultValue={valor ?? ""} placeholder={placeholder} inputMode={modo} autoComplete={autocompletar ?? "off"} autoFocus={foco} />}
    {(error || ayuda) && <span id={`${id}-d`} className={error ? "error" : "ayuda"}>{error ?? ayuda}</span>}
  </div>;
}
export function Marca({ nombre, valor, marcado, children }: { nombre: string; valor?: string; marcado?: boolean; children: ReactNode }) {
  return <label className="opcion"><input type="checkbox" name={nombre} value={valor} defaultChecked={marcado} /><span>{children}</span></label>;
}
export function Grupo({ titulo, nombre, children }: { titulo: string; nombre?: string; children: ReactNode }) {
  const error = useContext(CtxErrores)[nombre ?? ""];
  return <fieldset><legend>{titulo}</legend>{children}{error && <span className="error menor peligro">{error}</span>}</fieldset>;
}

/* ---------- Acciones directas ---------- */
export function BotonAccion({ accion, children, clase = "boton chico" }: { accion: () => Promise<Resultado>; children: ReactNode; clase?: string }) {
  const [ocupado, iniciar] = useTransition();
  const avisar = useContext(CtxAvisos);
  return <button type="button" className={clase} disabled={ocupado} onClick={() => iniciar(async () => {
    try { const r = await accion(); if (!r.ok) avisar(r.error, true); else if (r.mensaje) avisar(r.mensaje); } catch (e) { avisar(sinRespuesta(e, "No hubo respuesta del servidor. Vuelve a intentarlo."), true); }
  })}>{children}</button>;
}
export function SelectorEstado({ actual, opciones, accion, etiqueta }: { actual: string; opciones: { v: string; t: string }[]; accion: (estado: string) => Promise<Resultado>; etiqueta: string }) {
  const [ocupado, iniciar] = useTransition();
  const avisar = useContext(CtxAvisos);
  return <select className="selector-estado" aria-label={etiqueta} value={actual} disabled={ocupado} onChange={(e) => { const v = e.target.value; iniciar(async () => {
    try { const r = await accion(v); if (!r.ok) avisar(r.error, true); } catch (x) { avisar(sinRespuesta(x, "No hubo respuesta del servidor. Vuelve a intentarlo."), true); }
  }); }}>{opciones.map((o) => <option key={o.v} value={o.v}>{o.t}</option>)}</select>;
}

/* ---------- Presupuesto con cuotas ---------- */
interface Hito { clave: number; descripcion: string; porcentaje: string; diasPlazo: string }
const leer = (v: string) => { try { return leerNumeroLocal(v); } catch { return null; } };
function EstadoSuma({ puntos }: { puntos: (string | null)[] }) {
  const u = puntos.every((p) => p !== null) ? sumaPorcentajes(puntos as string[]) : null;
  return <span className={`menor ${u === 1_000_000n ? "tenue" : "aviso"}`}>{u === null ? "Hay un porcentaje que no es un número" : u === 1_000_000n ? "Suma 100 %" : `Suma ${aTexto(u).replace(".", ",")} %; debe ser 100 %`}</span>;
}
export function EditorPresupuesto({ inicial }: { inicial: { moneda: Moneda; neto: string; impuestoPuntos: string; vigenteHasta: string | null; condiciones: string | null; hitos: { descripcion: string; porcentaje: string; diasPlazo: number | null }[] } }) {
  const [moneda, setMoneda] = useState<Moneda>(inicial.moneda);
  const [neto, setNeto] = useState(inicial.neto);
  const [imp, setImp] = useState(inicial.impuestoPuntos);
  const n = useRef(inicial.hitos.length);
  const [hitos, setHitos] = useState<Hito[]>(inicial.hitos.map((h, i) => ({ clave: i, descripcion: h.descripcion, porcentaje: h.porcentaje, diasPlazo: h.diasPlazo?.toString() ?? "" })));
  useFilasGuardadas<Omit<Hito, "clave">>("hitos", (l) => setHitos(l.map((h) => ({ ...h, clave: n.current++ }))));
  const errores = useContext(CtxErrores);
  const cambiar = (clave: number, c: Partial<Hito>) => setHitos((l) => l.map((h) => (h.clave === clave ? { ...h, ...c } : h)));
  const puntos = hitos.map((h) => leer(h.porcentaje));
  // Vista previa con las mismas funciones que usa el servidor al guardar; el importe que vale es el del servidor.
  let montos: string[] | null = null, totales: { impuesto: string; total: string } | null = null;
  try {
    const t = calcularPresupuesto(leer(neto)!, leer(imp)!, moneda); totales = t;
    montos = planificarCuotas({ ...t, moneda }, hitos.map((h, i) => ({ numero: i + 1, descripcion: h.descripcion, porcentaje: puntos[i]! }))).map((c) => c.total);
  } catch { /* incompleto mientras se escribe */ }
  const id = useId();
  const campo = (k: string, e: string, el: ReactNode) => <div className="campo"><label htmlFor={`${id}-${k}`}>{e}</label>{el}{errores[k] && <span className="error">{errores[k]}</span>}</div>;
  return <>
    <div className="par">
      {campo("moneda", "Moneda", <select id={`${id}-moneda`} name="moneda" value={moneda} onChange={(e) => setMoneda(e.target.value as Moneda)}><option>CLP</option><option>UF</option><option>USD</option></select>)}
      {campo("neto", "Neto", <input id={`${id}-neto`} name="neto" inputMode="decimal" value={neto} aria-invalid={!!errores.neto} onChange={(e) => setNeto(e.target.value)} />)}
      {campo("impuestoPuntos", "Impuesto (%)", <input id={`${id}-impuestoPuntos`} name="impuestoPuntos" inputMode="decimal" value={imp} aria-invalid={!!errores.impuestoPuntos} onChange={(e) => setImp(e.target.value)} />)}
      {campo("vigenteHasta", "Vigente hasta", <input id={`${id}-vigenteHasta`} name="vigenteHasta" type="date" defaultValue={inicial.vigenteHasta ?? ""} />)}
    </div>
    <p className="menor tenue" aria-live="polite">{totales ? <>Impuesto {formatear(totales.impuesto, moneda)}. Total <b className="fuerte">{formatear(totales.total, moneda)}</b></> : "Completa el neto y el impuesto para ver el total."}</p>
    <fieldset><legend>Cuotas o hitos de pago</legend>
      <div className="partes">{hitos.map((h, i) => <div className="linea" key={h.clave}>
        <input aria-label={`Descripción de la cuota ${i + 1}`} placeholder="Ej.: Anticipo" value={h.descripcion} onChange={(e) => cambiar(h.clave, { descripcion: e.target.value })} aria-invalid={!!errores[`hitos.${i}.descripcion`]} />
        <input aria-label={`Porcentaje de la cuota ${i + 1}`} placeholder="%" inputMode="decimal" value={h.porcentaje} onChange={(e) => cambiar(h.clave, { porcentaje: e.target.value })} aria-invalid={puntos[i] === null} />
        <input aria-label={`Días hasta la cuota ${i + 1}`} placeholder="Días" inputMode="numeric" value={h.diasPlazo} onChange={(e) => cambiar(h.clave, { diasPlazo: e.target.value })} />
        <button type="button" className="boton texto" disabled={hitos.length === 1} onClick={() => setHitos((l) => l.filter((x) => x.clave !== h.clave))} aria-label={`Quitar la cuota ${i + 1}`}>Quitar</button>
        {montos && <span className="minimo" style={{ gridColumn: "1 / -1" }}>Cuota {i + 1}: {formatear(montos[i]!, moneda)} con impuesto</span>}
      </div>)}</div>
      <div className="acciones"><button type="button" className="boton chico" onClick={() => setHitos((l) => [...l, { clave: n.current++, descripcion: "", porcentaje: "", diasPlazo: "" }])}>Agregar cuota</button><EstadoSuma puntos={puntos} /></div>
      <span className="minimo">Los días se cuentan desde el inicio del proyecto. Si no hay fecha acordada, déjalos en blanco.</span>
      <input type="hidden" name="hitos" value={JSON.stringify(hitos.map(({ clave: _, ...h }) => h))} />
    </fieldset>
    <div className="campo"><label htmlFor={`${id}-cond`}>Condiciones</label><textarea id={`${id}-cond`} name="condiciones" defaultValue={inicial.condiciones ?? ""} /></div>
  </>;
}
export function EditorReparto({ participantes, inicial }: { participantes: { id: string; nombre: string }[]; inicial: { participanteId: string; porcentaje: string }[] }) {
  const n = useRef(inicial.length || 1);
  const [partes, setPartes] = useState((inicial.length ? inicial : [{ participanteId: "", porcentaje: "" }]).map((p, i) => ({ ...p, clave: i })));
  useFilasGuardadas<{ participanteId: string; porcentaje: string }>("partes", (l) => setPartes(l.map((p) => ({ ...p, clave: n.current++ }))));
  const cambiar = (clave: number, c: object) => setPartes((l) => l.map((p) => (p.clave === clave ? { ...p, ...c } : p)));
  return <fieldset><legend>Distribución del neto cobrado</legend>
    <div className="partes">{partes.map((p, i) => <div className="linea sin-plazo" key={p.clave}>
      <select aria-label={`Participante ${i + 1}`} value={p.participanteId} onChange={(e) => cambiar(p.clave, { participanteId: e.target.value })}><option value="">Elige un participante</option>{participantes.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select>
      <input aria-label={`Porcentaje ${i + 1}`} placeholder="%" inputMode="decimal" value={p.porcentaje} onChange={(e) => cambiar(p.clave, { porcentaje: e.target.value })} />
      <button type="button" className="boton texto" disabled={partes.length === 1} onClick={() => setPartes((l) => l.filter((x) => x.clave !== p.clave))}>Quitar</button>
    </div>)}</div>
    <div className="acciones"><button type="button" className="boton chico" onClick={() => setPartes((l) => [...l, { participanteId: "", porcentaje: "", clave: n.current++ }])}>Agregar participante</button><EstadoSuma puntos={partes.map((p) => leer(p.porcentaje))} /></div>
    <input type="hidden" name="partes" value={JSON.stringify(partes.map(({ clave: _, ...p }) => p))} />
  </fieldset>;
}
/** Muestra los campos de UF solo cuando el pago en pesos se aplica a una cuota en UF. */
export function MonedaCobro({ cuota }: { cuota: Moneda }) {
  const [m, setM] = useState<Moneda>(cuota === "UF" ? "CLP" : cuota);
  const id = useId();
  return <><div className="campo"><label htmlFor={id}>Moneda recibida</label><select id={id} name="moneda" value={m} onChange={(e) => setM(e.target.value as Moneda)}>{cuota === "UF" ? <><option>CLP</option><option>UF</option></> : <option>{cuota}</option>}</select></div>
    {cuota === "UF" && m === "CLP" && <><Campo nombre="uf.valor" etiqueta="Valor de la UF" modo="decimal" placeholder="Ej.: 39.123,45" /><Campo nombre="uf.fecha" etiqueta="Fecha de ese valor" tipo="date" /><Campo nombre="uf.fuente" etiqueta="Fuente" placeholder="Ej.: Banco Central" /></>}</>;
}
