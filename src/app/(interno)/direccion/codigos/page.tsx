import Link from "next/link";
import { etiqueta } from "@/dominio/estados";
import { registroDeCodigos } from "@/modulos/panorama";
import { Encabezado, uno, type Params } from "@/ui/base";
import { tableroProyectos } from "@/ui/tablero/definiciones";
import { Tablero } from "@/ui/tablero/tablero";
import { EnPanel, PanelProyecto } from "@/ui/paneles";
import { exigirSesion } from "@/web/sesion";
export const metadata = { title: "Registro de ID" };
const SERIES = { proyecto: "Proyectos", ejecucion: "Ejecuciones", mantencion: "Mantenciones" }, corto = (c: string) => c.replace(/^ID-/, "");
export default async function Codigos({ searchParams }: { searchParams: Promise<Params> }) {
  const { actor } = await exigirSesion("direccion.leer"), p = await searchParams, [r, datos] = await Promise.all([registroDeCodigos(actor), tableroProyectos(actor, { q: uno(p, "q") })]);
  return <><Encabezado titulo="Registro de ID" descripcion="Un ID no se repite: SOREN asigna el siguiente libre de cada serie y rechaza los que ya existen." />
    <div className="casillero">{r.series.map((s) => <section key={s.tipo}><h2>{SERIES[s.tipo]}<small>Próximo libre: <b>{s.siguiente}</b></small></h2>{s.antes > 0 && <p className="menor tenue">{s.antes === 1 ? "Hay 1 ID anterior" : `Hay ${s.antes} ID anteriores`} en la tabla.</p>}
        <ul>{s.casillas.map((c) => <li key={c.codigo}>{c.proyectoId ? <Link href={`/proyectos/${c.proyectoId}`} data-e={c.estado} title={`${c.codigo} · ${c.nombre}, ${etiqueta(c.estado).toLowerCase()}`}>{corto(c.codigo)}</Link> : <span data-e={c.estado} title={c.estado === "siguiente" ? "Próximo libre" : "Sin usar"}>{corto(c.codigo)}</span>}</li>)}</ul></section>)}
      <p className="leyenda menor"><i data-e="en_desarrollo" />En desarrollo<i data-e="congelado" />Congelado<i data-e="terminado" />Terminado<i data-e="siguiente" />Próximo libre<i data-e="libre" />Sin usar</p>
      {r.fuera.length > 0 && <p className="menor">Fuera de serie: {r.fuera.map((x, i) => <span key={x.proyectoId}>{i > 0 && ", "}<Link href={`/proyectos/${x.proyectoId}`}>{x.codigo}</Link></span>)}</p>}</div>
    <Tablero datos={datos} /><EnPanel id={uno(p, "elemento")} de={(id) => <PanelProyecto actor={actor} id={id} />} /></>;
}
