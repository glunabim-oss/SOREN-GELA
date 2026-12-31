import Form from "next/form";
import Link from "next/link";
import type { ReactNode } from "react";
import { etiqueta, siguientes, type MAPAS } from "@/dominio/estados";
import { formatearFecha, formatearMomento, hoy } from "@/dominio/fechas";
import type { Indicador } from "@/modulos/direccion";
import { LogoGela, NombreSoren } from "@/ui/marca";

const TONO: Record<string, string> = {
  en_desarrollo: "info", en_curso: "info", enviado: "info", propuesta_enviada: "info", en_revision: "info", parcial: "info", ejecutando: "info", prevista: "hueco", pendiente: "hueco", nueva: "hueco", borrador: "hueco", en_cola: "hueco", disponible: "hueco", programada: "hueco", preparando: "info", migrando: "info", verificando: "info",
  terminado: "exito", completada: "exito", aprobado: "exito", ganada: "exito", cobrada: "exito", entregado: "exito", pagado: "exito", activo: "exito", correcto: "exito", aprobada: "exito", conciliado: "exito", instalada: "exito",
  congelado: "aviso", bloqueada: "aviso", pre_cierre: "aviso", observado: "aviso", alta: "aviso", vencida: "peligro", bloqueado: "peligro", revision_manual: "peligro", critica: "peligro", fallida: "peligro", revertida: "aviso",
};
export const Estado = ({ v, texto }: { v: string; texto?: string }) => <span className="estado" data-t={TONO[v]}>{texto ?? etiqueta(v)}</span>;
export const Fecha = ({ v, vence }: { v: string | null | undefined; vence?: boolean }) => <span className={`nowrap ${vence && v && v < hoy() ? "peligro" : v ? "" : "tenue"}`}>{formatearFecha(v)}{vence && v && v < hoy() ? " (vencida)" : ""}</span>;
export const Momento = ({ v }: { v: string | Date }) => <time className="nowrap" dateTime={new Date(v).toISOString()}>{formatearMomento(v)}</time>;
export function Avance({ hechas, total }: { hechas: number; total: number }) {
  if (!total) return <span className="tenue menor">Sin tareas</span>;
  return <span className="avance"><i style={{ "--v": `${Math.round((hechas / total) * 100)}%` } as React.CSSProperties} aria-hidden /><span>{hechas} de {total}</span></span>;
}
/** Pantallas sin navegación (ingreso, clave, avisos): nombre arriba, hoja blanca y el logo de GELA al pie, como la entrada de LIV. */
export function Acceso({ lema, children }: { lema?: string; children: ReactNode }) {
  return <main className="acceso"><div><NombreSoren alto={44} />{lema && <p className="lema">{lema}</p>}<div className="hoja">{children}</div></div><span className="casa"><LogoGela alto={28} /></span></main>;
}
export function Encabezado({ titulo, descripcion, migas, children }: { titulo: ReactNode; descripcion?: ReactNode; migas?: { ruta: string; texto: string }[]; children?: ReactNode }) {
  return <header className="encabezado"><div>{migas && <nav className="migas" aria-label="Ubicación">{migas.map((m) => <Link key={m.ruta} href={m.ruta}>{m.texto}</Link>)}</nav>}<h1>{titulo}</h1>{descripcion && <p className="tenue">{descripcion}</p>}</div>{children && <div className="acciones">{children}</div>}</header>;
}
export function Seccion({ titulo, accion, children, nota }: { titulo: string; accion?: ReactNode; children: ReactNode; nota?: string }) {
  return <section className="seccion"><header><h2>{titulo}</h2>{accion && <div className="acciones">{accion}</div>}</header>{nota && <p className="menor tenue">{nota}</p>}{children}</section>;
}
export const Vacio = ({ titulo, children }: { titulo: string; children?: ReactNode }) => <div className="vacio"><b>{titulo}</b>{children}</div>;
export interface Columna<T> { t: string; v: (f: T) => ReactNode; num?: boolean }
export function Tabla<T extends { id: string }>({ columnas, filas, vacio, clave }: { columnas: Columna<T>[]; filas: T[]; vacio: ReactNode; clave?: (f: T) => string }) {
  if (!filas.length) return vacio;
  return <div className="tabla-marco"><table><thead><tr>{columnas.map((c) => <th key={c.t} scope="col" className={c.num ? "num" : undefined}>{c.t}</th>)}</tr></thead>
    <tbody>{filas.map((f) => <tr key={clave ? clave(f) : f.id}>{columnas.map((c) => <td key={c.t} data-r={c.t} className={c.num ? "num" : undefined}>{c.v(f)}</td>)}</tr>)}</tbody></table></div>;
}
export type Params = Record<string, string | string[] | undefined>;
export const uno = (p: Params, k: string) => { const v = p[k]; return (Array.isArray(v) ? v[0] : v) || undefined; };
export const entero = (p: Params) => Number(uno(p, "pagina")) || 1;
export function Paginacion({ p, ruta, params }: { p: { total: number; pagina: number; paginas: number }; ruta: string; params: Params }) {
  if (p.paginas <= 1) return p.total ? <p className="menor tenue">{p.total} {p.total === 1 ? "registro" : "registros"}</p> : null;
  const a = (n: number) => { const q = new URLSearchParams(); for (const k of Object.keys(params)) { const v = uno(params, k); if (v && k !== "pagina") q.set(k, v); } q.set("pagina", String(n)); return `${ruta}?${q}`; };
  return <nav className="paginacion" aria-label="Páginas"><span>{p.total} registros. Página {p.pagina} de {p.paginas}</span><span className="acciones">{p.pagina > 1 && <Link className="boton chico" href={a(p.pagina - 1)}>Anterior</Link>}{p.pagina < p.paginas && <Link className="boton chico" href={a(p.pagina + 1)}>Siguiente</Link>}</span></nav>;
}
export function Filtros({ ruta, params, busca, selectores, ocultos }: { ruta: string; params: Params; busca?: string; selectores?: { nombre: string; etiqueta: string; todos: string; opciones: { v: string; t: string }[] }[]; ocultos?: string[] }) {
  return <Form action={ruta} className="filtros" role="search">
    {ocultos?.map((o) => uno(params, o) && <input key={o} type="hidden" name={o} value={uno(params, o)} />)}
    {busca && <label><span className="oculto">{busca}</span><input type="search" name="q" placeholder={busca} defaultValue={uno(params, "q")} /></label>}
    {selectores?.map((s) => <label key={s.nombre}><span className="oculto">{s.etiqueta}</span><select name={s.nombre} defaultValue={uno(params, s.nombre) ?? ""} key={uno(params, s.nombre)}><option value="">{s.todos}</option>{s.opciones.map((o) => <option key={o.v} value={o.v}>{o.t}</option>)}</select></label>)}
    <button className="boton">Filtrar</button>{Object.keys(params).some((k) => uno(params, k) && !ocultos?.includes(k) && k !== "pagina") && <Link className="boton texto" href={ruta}>Quitar filtros</Link>}
  </Form>;
}
export const opciones = (v: readonly string[]) => v.map((x) => ({ v: x, t: etiqueta(x) }));
export const personas = (l: { id: string; nombre: string }[]) => l.map((x) => ({ v: x.id, t: x.nombre }));
export const transiciones = (e: keyof typeof MAPAS, actual: string) => opciones([actual, ...siguientes(e, actual)]);
export function Indicadores({ lista, calculadoEn }: { lista: Indicador[]; calculadoEn: Date }) {
  if (!lista.length) return null;
  return <div className="seccion"><div className="indicadores">{lista.map((i) => <article key={i.clave} className="indicador" data-atencion={i.atencion}><h3 className="menor tenue">{i.nombre}</h3><Link className="valor" href={i.enlace}>{i.valores.map((v) => <div key={v}>{v}</div>)}</Link>
    <details><summary>Cómo se calcula</summary><p>{i.definicion}</p><p>Fuente: {i.fuente}. Filtro: {i.filtros}.</p></details></article>)}</div><p className="minimo">Calculado el <Momento v={calculadoEn} />. Cada cifra abre los registros que la explican.</p></div>;
}
export function Actividad({ filas, conProyecto }: { filas: { id: string; actor_tipo: string; actor_nombre: string; resumen: string; creado_en: string; codigo: string | null; proyecto_id: string | null; cambios: Record<string, unknown> | null }[]; conProyecto?: boolean }) {
  const ACTOR: Record<string, string> = { servicio: "servicio", sistema: "automatización", cliente: "cliente" };
  if (!filas.length) return <Vacio titulo="Sin actividad registrada" />;
  return <ul className="lista">{filas.map((f) => <li key={f.id}><div className="fila"><span><b className="fuerte">{f.actor_nombre}</b>{ACTOR[f.actor_tipo] && <span className="tenue"> ({ACTOR[f.actor_tipo]})</span>}: {f.resumen}</span><span className="minimo">{conProyecto && f.codigo && <><Link href={`/proyectos/${f.proyecto_id}`}>{f.codigo}</Link> · </>}<Momento v={f.creado_en} /></span></div>
    {f.cambios && Object.keys(f.cambios).length > 0 && <details className="minimo"><summary>Ver detalle</summary><pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{Object.entries(f.cambios).map(([k, v]) => { const x = v as { antes?: unknown; despues?: unknown }; return `${k}: ${x && typeof x === "object" && "despues" in x ? `${x.antes ?? "vacío"} → ${x.despues ?? "vacío"}` : typeof v === "object" ? JSON.stringify(v) : v}`; }).join("\n")}</pre></details>}</li>)}</ul>;
}
