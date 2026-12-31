import Link from "next/link";
import { formatear } from "@/dominio/dinero";
import { claves, etiqueta, OPORTUNIDAD } from "@/dominio/estados";
import { listarOportunidades } from "@/modulos/comercial";
import { puede } from "@/modulos/nucleo";
import { Encabezado, entero, Estado, Fecha, Filtros, opciones, Paginacion, Tabla, uno, Vacio, type Params } from "@/ui/base";
import { NuevaOportunidad } from "@/ui/comercial";
import { exigirSesion } from "@/web/sesion";
export const metadata = { title: "Oportunidades" };
const ETAPAS = ["nueva", "en_estudio", "propuesta_enviada", "pre_cierre"];
export default async function Oportunidades({ searchParams }: { searchParams: Promise<Params> }) {
  const { actor } = await exigirSesion("comercial.leer");
  const p = await searchParams, tablero = uno(p, "vista") === "tablero";
  const r = await listarOportunidades(actor, { q: uno(p, "q"), estado: tablero ? "abiertas" : uno(p, "estado"), tipo: uno(p, "tipo"), licitacion: uno(p, "licitacion") === "1", orden: uno(p, "orden"), pagina: tablero ? 1 : entero(p), porPagina: tablero ? 200 : undefined });
  const vacio = <Vacio titulo="No hay oportunidades que mostrar">Crea una desde aquí o ajusta los filtros.</Vacio>;
  return <><Encabezado titulo="Oportunidades y licitaciones"><Link className="boton" href={`/comercial/oportunidades${tablero ? "" : "?vista=tablero"}`}>{tablero ? "Ver como tabla" : "Ver como tablero"}</Link>{puede(actor, "comercial.editar") && <NuevaOportunidad actor={actor} />}</Encabezado>
    <Filtros ruta="/comercial/oportunidades" params={p} ocultos={["vista"]} busca="Buscar por oportunidad o cliente" selectores={[...(tablero ? [] : [{ nombre: "estado", etiqueta: "Etapa", todos: "Todas las etapas", opciones: [{ v: "abiertas", t: "Abiertas" }, ...opciones(claves(OPORTUNIDAD))] }]), { nombre: "tipo", etiqueta: "Tipo", todos: "Todos los tipos", opciones: opciones(["proyecto", "ejecucion", "mantencion"]) }, { nombre: "licitacion", etiqueta: "Licitación", todos: "Con y sin licitación", opciones: [{ v: "1", t: "Solo licitaciones" }] }, { nombre: "orden", etiqueta: "Orden", todos: "Más recientes", opciones: [{ v: "cierre", t: "Por cierre estimado" }, { v: "nombre", t: "Por nombre" }] }]} />
    {tablero ? (r.total ? <div className="tablero">{ETAPAS.map((e) => { const f = r.filas.filter((o) => o.estado === e); return <section key={e}><h3>{etiqueta(e)}<span className="tenue">{f.length}</span></h3>{f.map((o) => <article className="ficha" key={o.id}><Link className="fuerte" href={`/comercial/oportunidades/${o.id}`}>{o.nombre}</Link><span className="tenue">{o.cliente}</span>{o.neto && <span>{formatear(o.neto, o.moneda!)} neto</span>}{o.cierre_estimado && <span className="minimo">Cierre: <Fecha v={o.cierre_estimado} vence /></span>}</article>)}</section>; })}</div> : vacio)
      : <><Tabla filas={r.filas} vacio={vacio} columnas={[{ t: "Oportunidad", v: (o) => <><Link className="titulo" href={`/comercial/oportunidades/${o.id}`}>{o.nombre}</Link><div className="minimo">{o.cliente}{o.es_licitacion && " · Licitación"}</div></> }, { t: "Etapa", v: (o) => <Estado v={o.estado} /> }, { t: "Tipo", v: (o) => etiqueta(o.tipo) }, { t: "Presupuesto neto", num: true, v: (o) => o.neto ? <>{formatear(o.neto, o.moneda!)}<div className="minimo">v{o.version}</div></> : <span className="tenue">Sin presupuesto</span> }, { t: "Responsable", v: (o) => o.responsable ?? <span className="tenue">Sin asignar</span> }, { t: "Cierre estimado", v: (o) => <Fecha v={o.cierre_estimado} vence={o.estado !== "ganada" && o.estado !== "perdida"} /> }]} /><Paginacion p={r} ruta="/comercial/oportunidades" params={p} /></>}</>;
}
