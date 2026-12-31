import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { eq } from "drizzle-orm";
import { bd } from "@/datos/conexion";
import { organizaciones, proyectos as tProyectos } from "@/datos/esquema";
import { formatear, formatearCampo, formatearPuntos } from "@/dominio/dinero";
import { etiqueta, siguientes } from "@/dominio/estados";
import { hoy } from "@/dominio/fechas";
import { contactosDe, hitosDePresupuesto, listarOportunidades, obtenerCliente, obtenerOportunidad, presupuestosDe, seguimientosDe } from "@/modulos/comercial";
import { listarDocumentos } from "@/modulos/documentos";
import { comentariosDe, historialDe, type Registro } from "@/modulos/elementos";
import { leerGasto, listarCobros, listarCuotas, listarLiquidaciones, obtenerCuota } from "@/modulos/finanzas";
import { listarPersonas, puede, type Actor } from "@/modulos/nucleo";
import { entregablesDe, fichaProyecto, leerEntregable, leerTarea, listarPlantillas, listarProyectos, planDe } from "@/modulos/operaciones";
import * as ac from "@/web/acciones/comercial";
import * as fz from "@/web/acciones/finanzas";
import { editarTarea, revisarEntregable } from "@/web/acciones/operaciones";
import { comentar } from "@/web/acciones/tableros";
import { oNoEncontrado } from "@/web/sesion";
import { Actividad, Avance, Estado, Fecha, Momento, opciones, personas, Seccion, Tabla, Vacio } from "./base";
import { BotonAccion, Campo, Dialogo, Formulario, Marca } from "./cliente";
import { CamposCliente, CamposOportunidad, CamposPresupuesto, NuevaOportunidad } from "./comercial";
import { ListaDocumentos, SubirDocumento } from "./documentos";
import { AccionesCuota, TablaCobros, TablaPartes } from "./finanzas";
import { Panel } from "./tablero/panel";
import { CamposTarea } from "./tareas";

type Props = { actor: Actor; id: string };
/** Muestra el panel del registro elegido en la dirección (?elemento=…) sin detener el tablero mientras carga. */
export const EnPanel = ({ id, de }: { id?: string; de: (id: string) => ReactNode }) => id ? <Suspense key={id} fallback={<Panel titulo="Cargando…" secciones={[{ id: "detalle", t: "Detalle", contenido: <div className="cargando" /> }]} />}>{de(id)}</Suspense> : null;

/** Conversación e historial, iguales en todos los registros. */
async function comunes(actor: Actor, tipo: Registro, id: string) {
  const [coms, historial] = await Promise.all([comentariosDe(actor, tipo, id), historialDe(actor, tipo, id)]);
  return [
    { id: "conversacion", t: `Conversación${coms.length ? ` (${coms.length})` : ""}`, contenido: <div className="pila"><Formulario accion={comentar.bind(null, tipo, id)} enviar="Comentar"><Campo nombre="texto" etiqueta="Escribe una actualización" tipo="textarea" ayuda="La ven las personas con acceso a este registro. Nunca aparece en el portal del cliente." /></Formulario>
      {coms.length ? <ul className="lista">{coms.map((c) => <li key={c.id}><div className="fila"><b className="fuerte">{c.autor}</b><span className="minimo"><Momento v={c.creado_en} /></span></div><p className="pre">{c.texto}</p></li>)}</ul> : <p className="tenue">Todavía no hay comentarios.</p>}</div> },
    { id: "historial", t: "Historial", contenido: <Actividad filas={historial} /> },
  ];
}

export async function PanelCliente({ actor, id }: Props) {
  const c = await oNoEncontrado(obtenerCliente(actor, id));
  const [contactos, ops, proyectos] = await Promise.all([contactosDe(actor, id), listarOportunidades(actor, { clienteId: id, porPagina: 50 }), listarProyectos(actor, { clienteId: id, porPagina: 50 })]);
  const edita = puede(actor, "comercial.editar");
  return <Panel titulo={c.nombre} detalle={<Estado v={c.estado} />} secciones={[{ id: "detalle", t: "Detalle", contenido: <><div className="acciones">{edita && <><Dialogo boton="Editar cliente"><Formulario accion={ac.editarCliente.bind(null, id)} limpiar={false}><CamposCliente c={c} /></Formulario></Dialogo>{c.estado !== "bloqueado" && <NuevaOportunidad actor={actor} clienteId={id} />}</>}</div>
    <div className="columnas"><div className="pila-g">
      <Seccion titulo="Oportunidades"><Tabla filas={ops.filas} vacio={<Vacio titulo="Sin oportunidades" />} columnas={[{ t: "Oportunidad", v: (o) => <Link className="titulo" href={`/comercial/oportunidades?elemento=${o.id}`}>{o.nombre}</Link> }, { t: "Estado", v: (o) => <Estado v={o.estado} /> }]} /></Seccion>
      <Seccion titulo="Proyectos"><Tabla filas={proyectos.filas} vacio={<Vacio titulo="Sin proyectos">Nacen al adjudicar un presupuesto aprobado.</Vacio>} columnas={[{ t: "Proyecto", v: (p) => <Link className="titulo" href={`/proyectos/${p.id}`}>{p.codigo} · {p.nombre}</Link> }, { t: "Estado", v: (p) => <Estado v={p.estado} /> }]} /></Seccion>
    </div><div className="pila-g">
      <Seccion titulo="Contactos" accion={edita && <Dialogo boton="Agregar contacto" clase="boton chico"><Formulario accion={ac.crearContacto.bind(null, id)} enviar="Agregar"><Campo nombre="nombre" etiqueta="Nombre" /><Campo nombre="cargo" etiqueta="Cargo" /><div className="par"><Campo nombre="correo" etiqueta="Correo" tipo="email" /><Campo nombre="telefono" etiqueta="Teléfono" /></div></Formulario></Dialogo>}>
        {contactos.length ? <ul className="lista">{contactos.map((x) => <li key={x.id}><b className="fuerte">{x.nombre}</b><span className="menor tenue">{[x.cargo, x.correo, x.telefono].filter(Boolean).join(" · ")}</span></li>)}</ul> : <p className="tenue">Sin contactos registrados.</p>}</Seccion>
      <Seccion titulo="Datos"><dl className="datos">{[["Razón social", c.razonSocial], ["RUT", c.rut], ["Giro", c.giro], ["Dirección", c.direccion], ["Notas", c.notas]].map(([k, v]) => <div key={k} style={{ display: "contents" }}><dt>{k}</dt><dd>{v || <span className="tenue">Sin registrar</span>}</dd></div>)}</dl></Seccion>
    </div></div></> }, ...(await comunes(actor, "cliente", id))]} />;
}

export async function PanelOportunidad({ actor, id }: Props) {
  const o = await oNoEncontrado(obtenerOportunidad(actor, id));
  const [cliente, presupuestos, seguimientos, docs, gente, plantillas, [org], [proyecto]] = await Promise.all([obtenerCliente(actor, o.clienteId), presupuestosDe(actor, id), seguimientosDe(actor, id), listarDocumentos(actor, { oportunidadId: id, porPagina: 100 }), listarPersonas(actor), listarPlantillas(actor), bd().select().from(organizaciones).where(eq(organizaciones.id, actor.organizacionId)), bd().select().from(tProyectos).where(eq(tProyectos.oportunidadId, id))]);
  const lista = await Promise.all(presupuestos.map(async (p) => ({ ...p, hitos: await hitosDePresupuesto(p) })));
  const abierta = o.estado !== "ganada" && o.estado !== "perdida", edita = puede(actor, "comercial.editar");
  const archivos = docs.filas.filter((d) => d.version_id).map((d) => ({ v: d.version_id!, t: `${d.titulo} (v${d.version})` }));
  const puedeNuevo = edita && abierta && !presupuestos.some((p) => p.estado === "borrador" || p.estado === "aprobado");
  const ultimo = lista[0];
  return <Panel titulo={o.nombre} detalle={<><Link href={`/comercial/clientes?elemento=${cliente.id}`}>{cliente.nombre}</Link> · {etiqueta(o.tipo)}{o.esLicitacion && " · Licitación"}</>} secciones={[{ id: "detalle", t: "Detalle", contenido: <><div className="acciones"><Estado v={o.estado} />{edita && abierta && <>{siguientes("oportunidad", o.estado).filter((e) => e !== "perdida").map((e) => <BotonAccion key={e} clase="boton" accion={ac.moverOportunidad.bind(null, id, e)}>Mover a «{etiqueta(e)}»</BotonAccion>)}
        <Dialogo boton="Marcar perdida"><Formulario accion={ac.perderOportunidad.bind(null, id)} enviar="Cerrar como perdida" riesgo><Campo nombre="motivoPerdida" etiqueta="Motivo de la pérdida" tipo="textarea" ayuda="Ayuda a entender qué ajustar en las próximas propuestas." /></Formulario></Dialogo>
        <Dialogo boton="Editar"><Formulario accion={ac.editarOportunidad.bind(null, id)} limpiar={false}><CamposOportunidad o={o} gente={gente} /></Formulario></Dialogo></>}
      {edita && o.estado === "perdida" && <BotonAccion clase="boton" accion={ac.moverOportunidad.bind(null, id, "en_estudio")}>Reabrir</BotonAccion>}</div>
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
    </div></div></> }, ...(await comunes(actor, "oportunidad", id))]} />;
}

export async function PanelProyecto({ actor, id }: Props) {
  const p = await oNoEncontrado(fichaProyecto(actor, id));
  return <Panel titulo={<>{p.codigo} · {p.nombre}</>} detalle={p.clienteNombre} secciones={[{ id: "detalle", t: "Detalle", contenido: <div className="pila"><div className="acciones"><Link className="boton principal" href={`/proyectos/${id}`}>Abrir tablero del proyecto</Link></div>
    <dl className="datos"><dt>Estado general</dt><dd><Estado v={p.estado} />{p.estadoMotivo && <div className="minimo">{p.estadoMotivo}</div>}</dd><dt>Fase técnica</dt><dd>{p.fase ?? "Sin fases"}</dd><dt>Avance de tareas</dt><dd><Avance hechas={p.completadas} total={p.tareas} /></dd><dt>Responsable</dt><dd>{p.responsable ?? "Sin asignar"}</dd><dt>Inicio</dt><dd><Fecha v={p.inicio} /></dd><dt>Término previsto</dt><dd><Fecha v={p.terminoPrevisto} vence={p.estado === "en_desarrollo"} /></dd><dt>Alcance</dt><dd className="pre">{p.alcance ?? "Sin registrar"}</dd></dl></div> }, ...(await comunes(actor, "proyecto", id))]} />;
}
export async function PanelTarea({ actor, id }: Props) {
  const x = await oNoEncontrado(leerTarea(actor, id));
  const [p, gente, plan] = await Promise.all([x.proyectoId ? fichaProyecto(actor, x.proyectoId) : null, listarPersonas(actor), x.proyectoId ? planDe(actor, x.proyectoId) : null]);
  const edita = puede(actor, "tareas.editar") && (!p || p.estado === "en_desarrollo" || p.estado === "congelado"), fila = plan?.tareas.find((t) => t.id === id);
  const t = fila ?? { id, titulo: x.titulo, detalle: x.detalle, estado: x.estado, prioridad: x.prioridad, fase_id: null, padre_id: x.padreId, responsable_id: x.responsableId, responsable: gente.find((g) => g.id === x.responsableId)?.nombre ?? null, inicio: x.inicio, vence: x.vence, requiere: [] };
  const madre = plan?.tareas.find((m) => m.id === x.padreId);
  return <Panel titulo={x.titulo} detalle={<><Estado v={x.estado} /> · {p ? <Link href={`/proyectos/${p.id}`}>{p.codigo} · {p.nombre}</Link> : "Tarea general"}{madre && ` · subtarea de ${madre.titulo}`}</>} secciones={[{ id: "detalle", t: "Detalle", contenido: edita ? <Formulario key={x.actualizadoEn.toISOString()} accion={editarTarea.bind(null, id)} limpiar={false}><CamposTarea t={t} gente={gente} fases={plan?.fases} otras={x.padreId ? undefined : plan?.tareas.filter((o) => !o.padre_id && o.id !== id)} /></Formulario>
    : <dl className="datos"><dt>Detalle</dt><dd className="pre">{x.detalle ?? "Sin detalle"}</dd><dt>Responsable</dt><dd>{t.responsable ?? "Sin asignar"}</dd><dt>Inicio</dt><dd><Fecha v={x.inicio} /></dd><dt>Vence</dt><dd><Fecha v={x.vence} /></dd></dl> }, ...(await comunes(actor, "tarea", id))]} />;
}
export async function PanelEntregable({ actor, id }: Props) {
  const x = await oNoEncontrado(leerEntregable(actor, id)), p = x.proyecto;
  const [lista, docs] = await Promise.all([entregablesDe(actor, p.id), listarDocumentos(actor, { proyectoId: p.id, ambito: "proyecto", porPagina: 200 })]);
  const e = lista.find((y) => y.id === id)!, edita = puede(actor, "proyectos.editar") && (p.estado === "en_desarrollo" || p.estado === "congelado");
  return <Panel titulo={e.nombre} detalle={<><Estado v={e.estado} /> · Comprometido: <Fecha v={e.vence} vence={e.estado !== "aprobado" && e.estado !== "entregado"} /></>} secciones={[{ id: "detalle", t: "Detalle", contenido: <div className="pila-g">
    {edita && <Seccion titulo="Registrar revisión" nota="Cada cambio queda numerado, con su autor y observaciones."><Formulario accion={revisarEntregable.bind(null, id)} enviar="Registrar"><Campo nombre="estado" etiqueta="Resultado" tipo="select" opciones={opciones(siguientes("entregable", e.estado))} /><Campo nombre="observaciones" etiqueta="Observaciones" tipo="textarea" /><Campo nombre="documentoId" etiqueta="Documento asociado" tipo="select" vacio={e.documento ? "Mantener el actual" : "Ninguno"} opciones={docs.filas.map((d) => ({ v: d.id, t: d.titulo }))} /></Formulario></Seccion>}
    <Seccion titulo="Documento">{e.documento ? <p>{e.documento}</p> : <p className="tenue">Sin documento asociado.</p>}</Seccion>
    <Seccion titulo="Revisiones">{e.revisiones.length ? <ul className="lista">{e.revisiones.map((r) => <li key={r.numero}><div className="fila"><span>{r.numero}. {etiqueta(r.resultado)}</span><span className="minimo">{r.autor} · <Momento v={r.fecha} /></span></div>{r.observaciones && <p className="menor pre">{r.observaciones}</p>}</li>)}</ul> : <p className="tenue">Sin revisiones registradas.</p>}</Seccion></div> }, ...(await comunes(actor, "entregable", id))]} />;
}
export async function PanelCuota({ actor, id }: Props) {
  const q = await oNoEncontrado(obtenerCuota(actor, id)), cobros = (await listarCobros(actor, { proyectoId: q.proyecto_id, porPagina: 200 })).filas.filter((c) => c.cuota === q.numero);
  return <Panel titulo={<>{q.codigo} · cuota {q.numero}</>} detalle={<><Estado v={q.estado} /> · {q.cliente}</>} secciones={[{ id: "detalle", t: "Detalle", contenido: <div className="pila-g"><AccionesCuota actor={actor} q={q} />
    <dl className="datos"><dt>Concepto</dt><dd>{q.descripcion}</dd><dt>Fecha prevista</dt><dd><Fecha v={q.fecha_prevista} vence={q.estado === "vencida"} /></dd>{q.porcentaje && <><dt>Parte del presupuesto</dt><dd>{formatearPuntos(q.porcentaje)}</dd></>}<dt>Neto pactado</dt><dd>{formatear(q.neto_pactado, q.moneda)}</dd><dt>Impuesto</dt><dd>{formatear(q.impuesto_pactado, q.moneda)}</dd><dt>Total pactado</dt><dd className="fuerte">{formatear(q.total_pactado, q.moneda)}</dd><dt>Cobrado</dt><dd>{formatear(q.cobrado, q.moneda)}</dd><dt>Pendiente</dt><dd className="fuerte">{formatear(q.pendiente, q.moneda)}</dd></dl>
    <Seccion titulo="Cobros reales de esta cuota"><TablaCobros actor={actor} filas={cobros} /></Seccion></div> }, ...(await comunes(actor, "cuota", id))]} />;
}
export async function PanelGasto({ actor, id }: Props) {
  const g = await oNoEncontrado(leerGasto(actor, id)), edita = puede(actor, "finanzas.editar"), m = g.moneda as "CLP";
  return <Panel titulo={g.concepto} detalle={<><Estado v={g.estado} /> · {formatear(g.monto, m)}</>} secciones={[{ id: "detalle", t: "Detalle", contenido: <div className="pila-g">
    {edita && siguientes("gasto", g.estado).length > 0 && <div className="acciones">{siguientes("gasto", g.estado).map((e) => e === "pagado" ? <Dialogo key={e} boton="Registrar pago" clase="boton principal" titulo={`Pago de ${g.concepto}`}><Formulario accion={fz.pagarGasto.bind(null, id)} enviar="Registrar pago"><div className="par"><Campo nombre="fecha" etiqueta="Fecha de pago" tipo="date" valor={hoy()} /><Campo nombre="referencia" etiqueta="N.º de comprobante" /></div></Formulario></Dialogo> : <BotonAccion key={e} clase="boton" accion={fz.moverGasto.bind(null, id, e)}>{e === "aprobado" ? "Aprobar" : e === "rechazado" ? "Rechazar" : "Volver a pendiente"}</BotonAccion>)}</div>}
    <dl className="datos"><dt>Importe</dt><dd className="fuerte">{formatear(g.monto, m)}</dd><dt>Fecha del gasto</dt><dd><Fecha v={g.fecha} /></dd><dt>Vence</dt><dd><Fecha v={g.vence} vence={g.estado !== "pagado" && g.estado !== "rechazado"} /></dd>{g.pagadoFecha && <><dt>Pagado el</dt><dd><Fecha v={g.pagadoFecha} /> · {g.pagadoReferencia}</dd></>}</dl></div> }, ...(await comunes(actor, "gasto", id))]} />;
}
/** Un cobro y una liquidación no se comentan aparte: su conversación está en la cuota que los origina. */
export async function PanelCobro({ actor, id }: Props) {
  const c = (await listarCobros(actor, { porPagina: 2000 })).filas.find((x) => x.aplicacion_id === id);
  if (!c) return <Panel titulo="Cobro no encontrado" secciones={[{ id: "detalle", t: "Detalle", contenido: <Vacio titulo="Este cobro no existe o no tienes acceso" /> }]} />;
  const cuota = (await listarCuotas(actor, { proyectoId: c.proyecto_id, porPagina: 200 })).filas.find((q) => q.numero === c.cuota);
  return <Panel titulo={formatear(c.monto, c.moneda)} detalle={<>{c.cliente} · recibido el <Fecha v={c.fecha} /></>} secciones={[{ id: "detalle", t: "Detalle", contenido: <div className="pila-g"><TablaCobros actor={actor} filas={[c]} conProyecto /><dl className="datos"><dt>Comprobante</dt><dd>{c.referencia}</dd><dt>Cuenta o medio</dt><dd>{c.origen}</dd>{c.uf_valor && <><dt>Valor UF usado</dt><dd>{formatearCampo(c.uf_valor)} ({c.uf_fuente})</dd></>}{cuota && <><dt>Cuota</dt><dd><Link href={`/finanzas/cuotas?elemento=${cuota.id}`}>{cuota.numero}. {cuota.descripcion}</Link></dd></>}</dl></div> }]} />;
}
export async function PanelLiquidacion({ actor, id }: Props) {
  const partes = (await listarLiquidaciones(actor, { porPagina: 2000 })).filas.filter((p) => p.liquidacion_id === id), x = partes[0];
  if (!x) return <PanelCobro actor={actor} id={id} />;
  return <Panel titulo={<>{x.codigo} · cuota {x.cuota}</>} detalle={<>Neto cobrado {formatear(x.base_neta, x.moneda)} el <Fecha v={x.fecha_cobro} /> · acuerdo v{x.acuerdo}</>} secciones={[{ id: "detalle", t: "Detalle", contenido: <TablaPartes actor={actor} filas={partes} /> }]} />;
}
