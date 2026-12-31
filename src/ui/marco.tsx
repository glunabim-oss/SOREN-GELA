"use client";
import Form from "next/form";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Dibujo, LogoGela, NombreSoren } from "@/ui/marca";

export interface Enlace { ruta: string; texto: string; escena?: boolean; hijos?: Enlace[] }
interface Proyecto { id: string; codigo: string; nombre: string; estado: string }
const Signo = ({ escena }: { escena?: boolean }) => <svg className="signo" viewBox="0 0 16 16" aria-hidden="true">{escena ? <path d="M3 13V8M8 13V3M13 13V6" /> : <path d="M2.500 3.500h11v9h-11zM2.500 6.500h11M6.500 6.500v6" />}</svg>;
const CARPETAS = [["en_desarrollo", "En desarrollo"], ["congelado", "Congelados"], ["terminado", "Terminados"]] as const;
/** Pantallas que ocupan todo el ancho: el edificio y las áreas que ya tienen su propia forma de trabajar. */
const ESCENAS = ["/", "/comercial", "/operaciones"];
const bajo = (ruta: string, base: string) => ruta === base || ruta.startsWith(`${base}/`);

/** Marco de la aplicación: departamentos arriba (abajo en el celular), cuenta a la derecha y los tableros del área a la izquierda. */
export function Marco({ areas, cuenta, proyectos, nombre, marcas, pie, children }: { areas: Enlace[]; cuenta: Enlace[]; proyectos: Proyecto[]; nombre: string; marcas?: ReactNode; pie: ReactNode; children: ReactNode }) {
  const ruta = usePathname(), area = areas.find((a) => bajo(ruta, a.ruta) || (a.ruta === "/operaciones" && bajo(ruta, "/proyectos"))), seccion = area ?? cuenta.find((c) => c.hijos && bajo(ruta, c.ruta));
  const lateral = seccion?.hijos && !ESCENAS.includes(ruta) ? seccion : null, clave = area?.ruta.slice(1);
  const menu = useRef<HTMLDivElement>(null);
  useEffect(() => { if (menu.current?.matches(":popover-open")) menu.current.hidePopover(); }, [ruta]);
  const iniciales = nombre.split(/\s+/).slice(0, 2).map((x) => x[0]).join("").toUpperCase();
  return <div className="lienzo" data-area={clave}>
    <header className="barra"><Link href="/" className="marca" aria-label="SOREN, volver al inicio"><LogoGela alto={32} /><NombreSoren alto={20} /></Link>
      <nav className="departamentos" aria-label="Departamentos"><Link href="/" className="solo-movil" aria-current={ruta === "/" ? "page" : undefined}><Dibujo de="/" />Inicio</Link>{areas.map((a) => <Link key={a.ruta} href={a.ruta} data-area={a.ruta.slice(1)} aria-current={a === area ? "true" : undefined}><Dibujo de={a.ruta} />{a.texto}</Link>)}</nav>
      <div className="barra-lado">{marcas}<Link href="/buscar" className="buscar-movil" aria-label="Buscar en SOREN"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M13.500 13.500 17 17M15 9A6 6 0 1 1 3 9a6 6 0 0 1 12 0z" /></svg></Link><Form action="/buscar" role="search"><label><span className="oculto">Buscar en SOREN</span><input type="search" name="q" placeholder="Buscar" /></label></Form>
        <button type="button" className="cuenta-boton" popoverTarget="cuenta" aria-label={`Cuenta de ${nombre}`}>{iniciales}</button></div>
      <div id="cuenta" popover="auto" ref={menu} className="cuenta"><b>{nombre}</b><nav aria-label="Cuenta">{cuenta.map((c) => <Link key={c.ruta} href={c.ruta} aria-current={bajo(ruta, c.ruta) ? "page" : undefined}>{c.texto}</Link>)}</nav><div className="cuenta-pie">{pie}</div></div>
    </header>
    <div className="marco" data-lateral={!!lateral}>
      {lateral && <Lateral key={lateral.ruta} seccion={lateral} proyectos={lateral.ruta === "/operaciones" ? proyectos : []} ruta={ruta} />}
      <main id="contenido" className={ESCENAS.includes(ruta) ? "contenido-escena" : "contenido"}>{children}</main>
    </div>
  </div>;
}

/** Los tableros del área abierta y, en Operaciones, una carpeta por estado con el tablero de cada proyecto. */
function Lateral({ seccion, proyectos, ruta }: { seccion: Enlace; proyectos: Proyecto[]; ruta: string }) {
  const [abierto, setAbierto] = useState(false);
  const [estado, setEstado] = useState<{ contraida?: boolean; cerradas: string[] }>({ cerradas: ["congelado", "terminado"] });
  useEffect(() => setAbierto(false), [ruta]);
  useEffect(() => { try { const x = localStorage.getItem("soren:lateral"); if (x) setEstado(JSON.parse(x)); } catch { /* sin preferencias */ } }, []);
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
      <nav className="nav" aria-label={`Tableros de ${seccion.texto}`}><h2>{seccion.texto}</h2><ul>{seccion.hijos!.map((h) => <li key={h.ruta}><Link href={h.ruta} aria-current={aqui(h.ruta)}><Signo escena={h.escena} /><span>{h.texto}</span></Link></li>)}
        {CARPETAS.map(([c, t]) => { const l = proyectos.filter((p) => p.estado === c), ver = !estado.cerradas.includes(c); return l.length > 0 && <li key={c}><button type="button" className="carpeta" aria-expanded={ver} onClick={() => alternar(c)}><i aria-hidden="true">›</i><span>{t}</span><small>{l.length}</small></button>
          {ver && <ul>{l.map((p) => { const r = `/proyectos/${p.id}`; return <li key={p.id}><Link href={r} aria-current={bajo(ruta, r) ? "page" : undefined} title={`${p.codigo} · ${p.nombre}`}><Signo /><span>{p.codigo} · {p.nombre}</span></Link></li>; })}</ul>}</li>; })}</ul></nav>
    </aside>
    <button type="button" className="boton principal menu-boton" aria-expanded={abierto} aria-controls="navegacion" onClick={() => setAbierto(!abierto)}>{abierto ? "Cerrar" : "Tableros"}</button>
  </>;
}
