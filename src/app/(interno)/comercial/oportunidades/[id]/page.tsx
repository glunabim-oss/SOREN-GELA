import Link from "next/link";
import { eq } from "drizzle-orm";
import { bd } from "@/datos/conexion";
import { organizaciones, proyectos as tProyectos } from "@/datos/esquema";
import { formatear, formatearPuntos } from "@/dominio/dinero";
import { etiqueta, siguientes } from "@/dominio/estados";
import { hoy } from "@/dominio/fechas";
import { hitosDePresupuesto, obtenerCliente, obtenerOportunidad, presupuestosDe, seguimientosDe } from "@/modulos/comercial";
import { listarDocumentos } from "@/modulos/documentos";
import { listarPersonas, puede } from "@/modulos/nucleo";
import { listarPlantillas } from "@/modulos/operaciones";
import { Encabezado, Estado, Fecha, Momento, opciones, personas, Seccion, Tabla, Vacio } from "@/ui/base";
import { BotonAccion, Campo, Dialogo, Formulario, Marca } from "@/ui/cliente";
import { CamposOportunidad, CamposPresupuesto } from "@/ui/comercial";
import { ListaDocumentos, SubirDocumento } from "@/ui/documentos";
import * as ac from "@/web/acciones/comercial";
import { exigirSesion, oNoEncontrado } from "@/web/sesion";
export const metadata = { title: "Oportunidad" };
export default async function Oportunidad({ params }: { params: Promise<{ id: string }> }) {
  const { actor } = await exigirSesion("comercial.leer");
  const { id } = await params;
  const o = await oNoEncontrado(obtenerOportunidad(actor, id));
  const [cliente, presupuestos, seguimientos, docs, gente, plantillas, [org], [proyecto]] = await Promise.all([obtenerCliente(actor, o.clienteId), presupuestosDe(actor, id), seguimientosDe(actor, id), listarDocumentos(actor, { oportunidadId: id, porPagina: 100 }), listarPersonas(actor), listarPlantillas(actor), bd().select().from(organizaciones).where(eq(organizaciones.id, actor.organizacionId)), bd().select().from(tProyectos).where(eq(tProyectos.oportunidadId, id))]);
  const lista = await Promise.all(presupuestos.map(async (p) => ({ ...p, hitos: await hitosDePresupuesto(p) })));
  const abierta = o.estado !== "ganada" && o.estado !== "perdida", edita = puede(actor, "comercial.editar");
  const archivos = docs.filas.filter((d) => d.version_id).map((d) => ({ v: d.version_id!, t: `${d.titulo} (v${d.version})` }));
  const puedeNuevo = edita && abierta && !presupuestos.some((p) => p.estado === "borrador" || p.estado === "aprobado");
  const ultimo = lista[0];
  return <><Encabezado migas={[{ ruta: "/comercial/oportunidades", texto: "Oportunidades" }]} titulo={o.nombre} descripcion={<><Link href={`/comercial/clientes/${cliente.id}`}>{cliente.nombre}</Link> · {etiqueta(o.tipo)}{o.esLicitacion && " · Licitación"}</>}>
      <Estado v={o.estado} />{edita && abierta && <>{siguientes("oportunidad", o.estado).filter((e) => e !== "perdida").map((e) => <BotonAccion key={e} clase="boton" accion={ac.moverOportunidad.bind(null, id, e)}>Pasar a {etiqueta(e).toLowerCase()}</BotonAccion>)}
        <Dialogo boton="Marcar perdida"><Formulario accion={ac.perderOportunidad.bind(null, id)} enviar="Cerrar como perdida" riesgo><Campo nombre="motivoPerdida" etiqueta="Motivo de la pérdida" tipo="textarea" ayuda="Ayuda a entender qué ajustar en las próximas propuestas." /></Formulario></Dialogo>
        <Dialogo boton="Editar"><Formulario accion={ac.editarOportunidad.bind(null, id)} limpiar={false}><CamposOportunidad o={o} gente={gente} /></Formulario></Dialogo></>}
      {edita && o.estado === "perdida" && <BotonAccion clase="boton" accion={ac.moverOportunidad.bind(null, id, "en_estudio")}>Reabrir</BotonAccion>}</Encabezado>
    {proyecto && <p className="panel">Adjudicada. Continúa en el proyecto <Link href={`/proyectos/${proyecto.id}`}>{proyecto.codigo} · {proyecto.nombre}</Link>.</p>}
    {o.motivoPerdida && <p className="panel">Motivo de la pérdida: {o.motivoPerdida}</p>}
    <div className="columnas"><div className="pila-g">
      <Seccion titulo="Presupuestos" accion={puedeNuevo && <Dialogo boton={ultimo ? "Nueva versión" : "Crear presupuesto"} clase="boton principal"><Formulario accion={ac.crearPresupuesto.bind(null, id)} enviar="Guardar borrador" limpiar={false}><CamposPresupuesto p={ultimo} impuesto={org!.impuestoPuntos} /></Formulario></Dialogo>}>
        {!lista.length && <Vacio titulo="Sin presupuestos">Un presupuesto define el neto, los impuestos y las cuotas que luego se convierten en el plan de cobros.</Vacio>}
        {lista.map((p) => <article className="panel pila" key={p.id}><header className="encabezado"><div><h3>Versión {p.version}</h3><span className="menor tenue">{p.vigenteHasta ? <>Vigente hasta <Fecha v={p.vigenteHasta} vence={p.estado === "enviado"} /></> : "Sin fecha de vigencia"}</span></div><div className="acciones"><Estado v={p.estado} />
            {edita && p.estado === "borrador" && <><Dialogo boton="Editar" titulo={`Editar borrador v${p.version}`}><Formulario accion={ac.editarPresupuesto.bind(null, p.id)} limpiar={false}><CamposPresupuesto p={p} impuesto={org!.impuestoPuntos} /></Formulario></Dialogo><BotonAccion clase="boton principal" accion={ac.enviarPresupuesto.bind(null, p.id)}>Marcar como enviado</BotonAccion></>}
            {p.estado === "enviado" && abierta && <>{edita && <Dialogo boton="Registrar rechazo"><Formulario accion={ac.rechazarPresupuesto.bind(null, p.id)} riesgo enviar="Registrar rechazo"><Campo nombre="motivo" etiqueta="Motivo" tipo="textarea" /></Formulario></Dialogo>}{puede(actor, "comercial.aprobar") && <Dialogo boton="Aprobar" clase="boton principal" titulo={`Aprobar presupuesto v${p.version}`}><Formulario accion={ac.aprobarPresupuesto.bind(null, p.id, id)} enviar="Aprobar presupuesto"><p className="tenue">Los importes quedan cerrados. Para cambiarlos después habrá que renegociar en una nueva oportunidad.</p><Campo nombre="documentoVersionId" etiqueta="Documento aceptado por el cliente" tipo="select" vacio="Adjuntar uno nuevo" opciones={archivos} /><Campo nombre="archivo" etiqueta="Archivo nuevo" tipo="file" />{p.vigenteHasta && p.vigenteHasta < hoy() && <Marca nombre="aceptarVencido">El presupuesto está vencido y el cliente acepta igualmente sus condiciones</Marca>}</Formulario></Dialogo>}</>}
            {p.estado === "aprobado" && !proyecto && puede(actor, "comercial.adjudicar") && <Dialogo boton="Adjudicar" clase="boton principal" titulo="Adjudicar y crear proyecto"><Formulario accion={ac.adjudicarPresupuesto.bind(null, p.id)} enviar="Crear proyecto"><p className="tenue">Se creará el proyecto con {p.hitos.length} cuotas previstas por {formatear(p.total, p.moneda)}. Todavía no es dinero cobrado.</p><Campo nombre="nombre" etiqueta="Nombre del proyecto" valor={o.nombre} /><div className="par"><Campo nombre="tipo" etiqueta="Tipo" tipo="select" valor={o.tipo} opciones={opciones(["proyecto", "ejecucion", "mantencion"])} /><Campo nombre="codigo" etiqueta="Código" placeholder="Automático" ayuda="En blanco se asigna el siguiente libre." /></div><div className="par"><Campo nombre="inicio" etiqueta="Inicio" tipo="date" valor={hoy()} /><Campo nombre="responsableId" etiqueta="Responsable" tipo="select" vacio="Sin asignar" valor={o.responsableId} opciones={personas(gente)} /></div><Campo nombre="plantillaVersionId" etiqueta="Plantilla de trabajo" tipo="select" vacio="Sin plantilla" opciones={plantillas.map((x) => ({ v: x.version_id, t: `${x.nombre} v${x.version}` }))} /></Formulario></Dialogo>}</div></header>
          <dl className="par">{([["Neto", formatear(p.neto, p.moneda)], [`Impuesto (${formatearPuntos(p.impuestoPuntos)})`, formatear(p.impuesto, p.moneda)], ["Total", formatear(p.total, p.moneda)]] as const).map(([k, v]) => <div key={k}><dt className="minimo">{k}</dt><dd className="fuerte">{v}</dd></div>)}</dl>
          <Tabla filas={p.hitos.map((h) => ({ ...h, id: String(h.numero) }))} vacio={null} columnas={[{ t: "Cuota", v: (h) => <>{h.numero}. {h.descripcion}</> }, { t: "Parte", num: true, v: (h) => formatearPuntos(h.porcentaje) }, { t: "Plazo", num: true, v: (h) => h.diasPlazo === null ? "Por acordar" : `${h.diasPlazo} días` }, { t: "Total", num: true, v: (h) => formatear(h.total, p.moneda) }]} />
          {p.condiciones && <p className="menor pre">{p.condiciones}</p>}{p.documentoVersionId && <p className="menor"><a href={`/api/documentos/${p.documentoVersionId}`}>Descargar documento aprobado</a>{p.aprobadoEn && <span className="tenue"> · Aprobado el <Momento v={p.aprobadoEn} /></span>}</p>}</article>)}</Seccion>
      <Seccion titulo="Documentos" accion={edita && <SubirDocumento destino={{ oportunidadId: id, ambito: "comercial" }} />}><ListaDocumentos actor={actor} filas={docs.filas} /></Seccion>
    </div><div className="pila-g">
      <Seccion titulo="Seguimiento" accion={edita && abierta && <Dialogo boton="Registrar" clase="boton chico" titulo="Registrar seguimiento"><Formulario accion={ac.seguir.bind(null, id)} enviar="Registrar"><Campo nombre="detalle" etiqueta="Qué se conversó" tipo="textarea" /><div className="par"><Campo nombre="proximaAccion" etiqueta="Próxima acción" /><Campo nombre="proximaFecha" etiqueta="Fecha" tipo="date" /></div></Formulario></Dialogo>}>
        {seguimientos.length ? <ul className="lista">{seguimientos.map((s) => <li key={s.id}><p className="pre">{s.detalle}</p>{s.proxima_accion && <span className="menor">Próximo: {s.proxima_accion}{s.proxima_fecha && <> · <Fecha v={s.proxima_fecha} /></>}</span>}<span className="minimo">{s.autor} · <Momento v={s.creado_en} /></span></li>)}</ul> : <p className="tenue">Sin seguimientos registrados.</p>}</Seccion>
      <Seccion titulo="Datos"><dl className="datos"><dt>Responsable</dt><dd>{gente.find((g) => g.id === o.responsableId)?.nombre ?? "Sin asignar"}</dd><dt>Cierre estimado</dt><dd><Fecha v={o.cierreEstimado} vence={abierta} /></dd><dt>Origen</dt><dd>{o.origen ?? "Sin registrar"}</dd><dt>Alcance</dt><dd className="pre">{o.alcance ?? "Sin registrar"}</dd></dl></Seccion>
    </div></div></>;
}
