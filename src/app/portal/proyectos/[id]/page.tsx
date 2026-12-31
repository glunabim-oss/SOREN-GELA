import { redirect } from "next/navigation";
import { proyectoPublicado } from "@/modulos/portal";
import { Encabezado, Estado, Fecha, Momento, Seccion } from "@/ui/base";
import { tamano } from "@/ui/documentos";
import { oNoEncontrado, visitanteActual } from "@/web/sesion";
export const metadata = { title: "Proyecto" };
export default async function Proyecto({ params }: { params: Promise<{ id: string }> }) {
  const v = await visitanteActual();
  if (!v) redirect("/portal");
  const { contenido: c, documentos, avances, publicado_en } = await oNoEncontrado(proyectoPublicado(v, (await params).id));
  return <><Encabezado migas={[{ ruta: "/portal", texto: "Tus proyectos" }]} titulo={c.proyecto.nombre} descripcion={<>{c.proyecto.codigo} · Actualizado el <Momento v={publicado_en} /></>} />
    <section className="panel pila"><h2>{c.estado}</h2><p className="pre">{c.resumen}</p></section>
    <div className="columnas"><div className="pila-g">
      <Seccion titulo="Avances">{avances.length ? <ul className="lista">{avances.map((a) => <li key={a.id}><span className="minimo"><Momento v={a.publicadoEn} /></span><p className="pre">{a.texto}</p></li>)}</ul> : <p className="tenue">Sin avances publicados.</p>}</Seccion>
      <Seccion titulo="Documentos">{documentos.length ? <ul className="lista">{documentos.map((d) => <li key={d.id}><div className="fila"><a href={`/api/portal/documentos/${d.id}`}>{d.titulo}</a><span className="minimo">{d.nombre_archivo} · {tamano(d.bytes)}</span></div></li>)}</ul> : <p className="tenue">Sin documentos compartidos.</p>}</Seccion>
    </div><div className="pila-g">
      <Seccion titulo="Hitos">{c.hitos.length ? <ul className="lista">{c.hitos.map((h, i) => <li key={i}><div className="fila"><span>{h.nombre}</span><Fecha v={h.fecha} /></div><Estado v={h.cumplidoEn ? "completada" : "pendiente"} texto={h.cumplidoEn ? "Cumplido" : "Por cumplir"} /></li>)}</ul> : <p className="tenue">Sin hitos publicados.</p>}</Seccion>
      <Seccion titulo="Entregables">{c.entregables.length ? <ul className="lista">{c.entregables.map((e, i) => <li key={i}><div className="fila"><span>{e.nombre}</span><Estado v={e.estado === "Disponible" ? "completada" : "pendiente"} texto={e.estado} /></div></li>)}</ul> : <p className="tenue">Sin entregables publicados.</p>}</Seccion>
    </div></div></>;
}
