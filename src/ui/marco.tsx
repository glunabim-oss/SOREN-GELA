"use client";
import Form from "next/form";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { PISO } from "@/ui/escena";
import { type Area, type Piso, Pisos } from "@/ui/escena/pisos";
import { LogoGela, NombreSoren } from "@/ui/marca";

export interface Enlace { ruta: string; texto: string; hijos?: Enlace[] }
export interface GrupoCrear { area: Area; texto: string; items: { ruta: string; texto: string }[] }
interface Proyecto { id: string; codigo: string; nombre: string; estado: string }
const CARPETAS = [["en_desarrollo", "En desarrollo"], ["congelado", "Congelados"], ["terminado", "Terminados"]] as const;
/** Pantallas que ocupan todo el ancho: el edificio y la vista propia de cada área. */
const ESCENAS = ["/", "/comercial", "/operaciones", "/finanzas", "/direccion"];
const bajo = (ruta: string, base: string) => ruta === base || ruta.startsWith(`${base}/`);

interface Props { areas: Enlace[]; pisos: Piso[]; frases: Partial<Record<string, string>>; cuenta: Enlace[]; proyectos: Proyecto[]; conteos: Record<string, number>; crear: GrupoCrear[]; nombre: string; marcas?: ReactNode; pie: ReactNode; children: ReactNode }
/** Marco de la aplicación: el edificio como menú, los tableros del área arriba, y crear, buscar y la cuenta a la derecha. */
export function Marco({ areas, pisos, frases, cuenta, proyectos, conteos, crear, nombre, marcas, pie, children }: Props) {
  // Un formulario de «Crear» se abre sobre la pantalla en la que se estaba: el marco sigue siendo el de esa pantalla.
  const camino = usePathname(), [ultima, setUltima] = useState(camino), ruta = camino.startsWith("/crear/") ? ultima : camino;
  if (ruta !== ultima) setUltima(ruta);
  const area = areas.find((a) => bajo(ruta, a.ruta) || (a.ruta === "/operaciones" && bajo(ruta, "/proyectos"))), seccion = area ?? cuenta.find((c) => c.hijos && bajo(ruta, c.ruta));
  const clave = area?.ruta.slice(1), inicio = ruta === "/", escena = ESCENAS.includes(ruta), Titulo = escena ? "h1" : "strong", hijo = !escena && !!seccion?.hijos?.some((h) => h.ruta === ruta);
  const marco = useRef<HTMLDivElement>(null), tableros = useRef<HTMLElement>(null);
  useEffect(() => { for (const x of marco.current?.querySelectorAll<HTMLElement>("[popover]:popover-open") ?? []) x.hidePopover(); const n = tableros.current, a = n?.querySelector<HTMLElement>("[aria-current]"); if (n && a) n.scrollLeft = a.offsetLeft - n.offsetLeft - 24; }, [camino]);
  const iniciales = nombre.split(/\s+/).slice(0, 2).map((x) => x[0]).join("").toUpperCase();
  const aqui = (h: Enlace) => (ruta === h.ruta ? "page" as const : h.ruta === "/operaciones/proyectos" && bajo(ruta, "/proyectos") ? "true" as const : undefined);
  return <div className="lienzo" data-area={clave} data-lugar={inicio ? "inicio" : "dentro"} ref={marco}>
    <header className="barra"><Link href="/" className="marca" aria-label="SOREN, volver al inicio"><LogoGela alto={32} /><NombreSoren alto={18} /></Link>
      <div className="barra-lado">{marcas}
        {crear.length > 0 && <button type="button" className="boton de-area crear-boton" popoverTarget="crear" aria-label="Crear"><i aria-hidden="true">+</i><span>Crear</span></button>}
        <Link href="/buscar" className="buscar-movil" aria-label="Buscar en SOREN"><Lupa /></Link><Form action="/buscar" role="search"><label><span className="oculto">Buscar en SOREN</span><Lupa /><input type="search" name="q" placeholder="Buscar" /></label></Form>
        <button type="button" className="cuenta-boton" popoverTarget="cuenta" aria-label={`Cuenta de ${nombre}`}>{iniciales}</button></div>
      <div id="cuenta" popover="auto" className="cuenta"><b>{nombre}</b><nav aria-label="Cuenta">{cuenta.map((c) => <Link key={c.ruta} href={c.ruta} aria-current={bajo(ruta, c.ruta) ? "page" : undefined}>{c.texto}</Link>)}</nav><div className="cuenta-pie">{pie}</div></div>
      {crear.length > 0 && <div id="crear" popover="auto" className="crear" aria-label="Qué quieres crear">{crear.map((g) => <section key={g.area} data-area={g.area}><img src={PISO[g.area]} alt="" /><h2>{g.texto}</h2><ul>{g.items.map((x) => <li key={x.ruta}><Link href={x.ruta} scroll={false}>{x.texto}</Link></li>)}</ul></section>)}</div>}
    </header>
    <Pisos pisos={pisos} actual={clave} />
    {seccion?.hijos && <div className="cabeza"><div className="cabeza-titulo"><Titulo>{seccion.texto}</Titulo>{clave && <p>{frases[clave]}</p>}{clave === "operaciones" && proyectos.length > 0 && <Indice proyectos={proyectos} ruta={ruta} />}</div>
      <nav className="tableros" aria-label={`Tableros de ${seccion.texto}`} ref={tableros}>{seccion.hijos.map((h) => <Link key={h.ruta} href={h.ruta} aria-current={aqui(h)}>{h.texto}{conteos[h.ruta] !== undefined && <small>{conteos[h.ruta]}</small>}</Link>)}</nav></div>}
    <main id="contenido" key={clave ?? (inicio ? "inicio" : "cuenta")} className={escena ? "contenido-escena" : "contenido"} data-hijo={hijo} data-con-cabeza={!!seccion?.hijos}>{children}</main>
  </div>;
}
const Lupa = () => <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M13.500 13.500 17 17M15 9A6 6 0 1 1 3 9a6 6 0 0 1 12 0z" /></svg>;

/** Salto directo a cualquier proyecto, agrupado como sus carpetas: en desarrollo, congelados y terminados. */
function Indice({ proyectos, ruta }: { proyectos: Proyecto[]; ruta: string }) {
  const [q, setQ] = useState(""), busca = q.trim().toLowerCase(), pasan = busca ? proyectos.filter((p) => `${p.codigo} ${p.nombre}`.toLowerCase().includes(busca)) : proyectos;
  return <><button type="button" className="boton chico" popoverTarget="indice">Ir a un proyecto</button>
    <div id="indice" popover="auto" className="indice"><input type="search" aria-label="Filtrar proyectos" placeholder="Nombre o ID" value={q} onChange={(e) => setQ(e.target.value)} />
      <nav aria-label="Proyectos">{CARPETAS.map(([c, t]) => { const l = pasan.filter((p) => p.estado === c); return l.length > 0 && <section key={c}><h3>{t}<small>{l.length}</small></h3><ul>{l.map((p) => <li key={p.id}><Link href={`/proyectos/${p.id}`} aria-current={bajo(ruta, `/proyectos/${p.id}`) ? "true" : undefined}><small>{p.codigo}</small>{p.nombre}</Link></li>)}</ul></section>; })}{!pasan.length && <p className="tenue">Ningún proyecto coincide.</p>}</nav></div></>;
}
