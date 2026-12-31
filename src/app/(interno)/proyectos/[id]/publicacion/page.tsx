import { listarDocumentos } from "@/modulos/documentos";
import { entregablesDe, fichaProyecto, listarProyectos, planDe } from "@/modulos/operaciones";
import { accesosDe, ESTADOS_PUBLICOS, publicacionesDe } from "@/modulos/portal";
import { Estado, Fecha, Momento, Seccion, Tabla, Vacio } from "@/ui/base";
import { BotonAccion, Campo, Dialogo, Formulario, Grupo, Marca } from "@/ui/cliente";
import { crearAcceso, publicar, retirar, revocarAcceso } from "@/web/acciones/operaciones";
import { exigirSesion, oNoEncontrado } from "@/web/sesion";
export const metadata = { title: "Publicación al cliente" };
export default async function Publicacion({ params }: { params: Promise<{ id: string }> }) {
  const { actor } = await exigirSesion("portal.publicar");
  const { id } = await params;
  const p = await oNoEncontrado(fichaProyecto(actor, id));
  const [pubs, accesos, { hitos }, entregables, docs, hermanos] = await Promise.all([publicacionesDe(actor, id), accesosDe(actor, id), planDe(actor, id), entregablesDe(actor, id), listarDocumentos(actor, { proyectoId: id, ambito: "proyecto", porPagina: 200 }), listarProyectos(actor, { clienteId: p.clienteId, porPagina: 100 })]);
  const vigente = pubs.find((x) => !x.retirada_en), archivos = docs.filas.filter((d) => d.version_id), otros = hermanos.filas.filter((x) => x.id !== id);
  const c = vigente?.contenido;
  return <div className="columnas"><div className="pila-g">
    <Seccion titulo={vigente ? "Preparar una publicación nueva" : "Preparar la primera publicación"} nota="El cliente verá exactamente lo que marques, como una copia fija. Los cambios internos posteriores no se publican solos.">
      <div className="panel"><Formulario accion={publicar.bind(null, id)} enviar="Publicar en el portal" limpiar={false}><Campo nombre="estado" etiqueta="Estado que verá el cliente" tipo="select" valor={c?.estado ?? "En desarrollo"} opciones={ESTADOS_PUBLICOS.map((e) => ({ v: e, t: e }))} /><Campo nombre="resumen" etiqueta="Resumen del proyecto" tipo="textarea" valor={c?.resumen} /><Campo nombre="avance" etiqueta="Avance de este período" tipo="textarea" ayuda="Se agrega al historial de avances del portal." />
        <Grupo titulo="Hitos visibles">{hitos.length ? hitos.map((h) => <Marca key={h.id} nombre="hitos" valor={h.id} marcado={c?.hitos.some((x) => x.nombre === h.nombre)}>{h.nombre} <span className="tenue">· <Fecha v={h.fecha} /></span></Marca>) : <span className="menor tenue">El proyecto no tiene hitos.</span>}</Grupo>
        <Grupo titulo="Entregables autorizados">{entregables.length ? entregables.map((e) => <Marca key={e.id} nombre="entregables" valor={e.id} marcado={c?.entregables.some((x) => x.nombre === e.nombre)}>{e.nombre}</Marca>) : <span className="menor tenue">El proyecto no tiene entregables.</span>}</Grupo>
        <Grupo titulo="Documentos compartidos">{archivos.length ? archivos.map((d) => <Marca key={d.id} nombre="documentos" valor={d.version_id!} marcado={vigente?.documentos.some((x) => x.id === d.version_id)}>{d.titulo} <span className="tenue">v{d.version}</span></Marca>) : <span className="menor tenue">El proyecto no tiene archivos.</span>}</Grupo></Formulario></div></Seccion>
    </div><div className="pila-g">
    <Seccion titulo="Accesos de clientes" accion={<Dialogo boton="Crear acceso" clase="boton chico" titulo="Crear acceso al portal"><Formulario accion={crearAcceso.bind(null, id)} enviar="Crear enlace"><Campo nombre="nombre" etiqueta="Nombre de la persona" /><Campo nombre="correo" etiqueta="Correo" tipo="email" ayuda="Para identificar a quién se entregó. SOREN no envía el correo." /><Campo nombre="dias" etiqueta="Vigencia en días" tipo="number" valor="90" />{otros.length > 0 && <Grupo titulo={`También puede ver estos proyectos de ${p.clienteNombre}`}>{otros.map((o) => <Marca key={o.id} nombre="proyectos" valor={o.id}>{o.codigo} · {o.nombre}</Marca>)}</Grupo>}</Formulario></Dialogo>}>
      {accesos.length ? <ul className="lista">{accesos.map((a) => { const activo = !a.revocado_en && !a.vencido; return <li key={a.id}><div className="fila"><span><b className="fuerte">{a.nombre}</b> <span className="tenue menor">{a.correo}</span></span><Estado v={activo ? "activo" : "inactivo"} texto={a.revocado_en ? "Revocado" : a.vencido ? "Vencido" : "Vigente"} /></div><div className="fila"><span className="minimo">Vence el <Momento v={a.expira_en} />. {a.ultimo_uso_en ? <>Último ingreso: <Momento v={a.ultimo_uso_en} /></> : "Sin ingresos"}</span>{activo && <BotonAccion clase="boton chico texto" accion={revocarAcceso.bind(null, a.id)}>Revocar</BotonAccion>}</div></li>; })}</ul> : <p className="tenue">Nadie del cliente tiene acceso todavía.</p>}</Seccion>
    <Seccion titulo="Historial de publicaciones"><Tabla filas={pubs} vacio={<Vacio titulo="Nada publicado">El portal no muestra este proyecto hasta que publiques.</Vacio>} columnas={[{ t: "Versión", v: (x) => <><span className="fuerte">v{x.version}</span>{x.id === vigente?.id && <span className="tenue"> visible</span>}<div className="minimo">{x.autor}, <Momento v={x.publicado_en} /></div></> }, { t: "Situación", v: (x) => x.retirada_en ? <span className="tenue">Retirada</span> : <BotonAccion clase="boton chico texto" accion={retirar.bind(null, x.id)}>Retirar</BotonAccion> }]} /></Seccion>
  </div></div>;
}
