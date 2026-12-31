import Link from "next/link";
import { formatear, formatearCampo, formatearPuntos } from "@/dominio/dinero";
import { hoy } from "@/dominio/fechas";
import type { FilaCobro, FilaCuota, FilaParte } from "@/modulos/finanzas";
import { puede, type Actor } from "@/modulos/nucleo";
import * as ac from "@/web/acciones/finanzas";
import { Estado, Fecha, Tabla, Vacio } from "./base";
import { BotonAccion, Campo, Dialogo, Formulario, MonedaCobro } from "./cliente";

export function AccionesCuota({ actor, q }: { actor: Actor; q: FilaCuota }) {
  if (!puede(actor, "finanzas.editar") || q.estado === "cobrada" || q.estado === "anulada") return null;
  return <div className="acciones">
      <Dialogo boton="Registrar cobro" clase="boton chico" titulo={`Cobro de ${q.codigo}, cuota ${q.numero}`}><Formulario accion={ac.registrarCobro.bind(null, q.id, q.proyecto_id)} enviar="Registrar cobro"><p className="tenue">Registra solo dinero ya recibido. Quedan {formatear(q.pendiente, q.moneda)} por cobrar.</p><div className="par"><Campo nombre="fecha" etiqueta="Fecha de recepción" tipo="date" valor={hoy()} /><MonedaCobro cuota={q.moneda} /><Campo nombre="monto" etiqueta="Importe recibido" modo="decimal" valor={q.moneda === "UF" ? "" : formatearCampo(q.pendiente)} /></div><div className="par"><Campo nombre="origen" etiqueta="Cuenta o medio" placeholder="Ej.: transferencia Banco Estado" /><Campo nombre="referencia" etiqueta="N.º de comprobante" /></div><Campo nombre="archivo" etiqueta="Respaldo" tipo="file" ayuda="Cartola o comprobante. Solo lo verá quien tenga acceso a Finanzas." /></Formulario></Dialogo>
      <Dialogo boton="Reprogramar" clase="boton chico texto" titulo={`Reprogramar cuota ${q.numero} de ${q.codigo}`}><Formulario accion={ac.reprogramarCuota.bind(null, q.id)}><Campo nombre="fechaPrevista" etiqueta="Nueva fecha prevista" tipo="date" valor={q.fecha_prevista} /><Campo nombre="motivo" etiqueta="Motivo" /></Formulario></Dialogo></div>;
}
export function TablaCuotas({ actor, filas, conProyecto }: { actor: Actor; filas: FilaCuota[]; conProyecto?: boolean }) {
  const edita = puede(actor, "finanzas.editar");
  return <Tabla filas={filas} vacio={<Vacio titulo="No hay cuotas que mostrar">Nacen al ganar una oportunidad. También puedes agregarlas con «Crear».</Vacio>} columnas={[
    { t: "Cuota", v: (q) => <>{conProyecto ? <Link className="titulo" href={`/proyectos/${q.proyecto_id}/finanzas`}>{q.codigo} · cuota {q.numero}</Link> : <span className="fuerte">{q.numero}. {q.descripcion}</span>}<div className="minimo">{conProyecto ? `${q.cliente} · ${q.descripcion}` : q.porcentaje && formatearPuntos(q.porcentaje)}</div></> },
    { t: "Fecha prevista", v: (q) => <Fecha v={q.fecha_prevista} /> }, { t: "Pactado", num: true, v: (q) => formatear(q.total_pactado, q.moneda) }, { t: "Cobrado", num: true, v: (q) => formatear(q.cobrado, q.moneda) }, { t: "Pendiente", num: true, v: (q) => <span className="fuerte">{formatear(q.pendiente, q.moneda)}</span> }, { t: "Situación", v: (q) => <Estado v={q.estado} /> },
    ...(edita ? [{ t: "Acciones", v: (q: FilaCuota) => <AccionesCuota actor={actor} q={q} /> }] : [])]} />;
}
export function TablaCobros({ actor, filas, conProyecto }: { actor: Actor; filas: FilaCobro[]; conProyecto?: boolean }) {
  const edita = puede(actor, "finanzas.editar");
  return <Tabla filas={filas} clave={(c) => c.aplicacion_id} vacio={<Vacio titulo="No hay cobros que mostrar">Aquí aparece solo el dinero efectivamente recibido.</Vacio>} columnas={[
    { t: "Recibido", v: (c) => <><Fecha v={c.fecha} /><div className="minimo">{conProyecto ? <><Link href={`/proyectos/${c.proyecto_id}/finanzas`}>{c.codigo}</Link> · cuota {c.cuota} · {c.cliente}</> : `Cuota ${c.cuota}`}</div></> },
    { t: "Importe", num: true, v: (c) => <><span className={c.anulado ? "tenue" : "fuerte"}>{formatear(c.monto, c.moneda)}</span>{c.uf_valor && <div className="minimo">{formatear(c.monto_cuota, c.cuota_moneda)} a {formatearCampo(c.uf_valor)} ({c.uf_fuente})</div>}</> },
    { t: "Origen y comprobante", v: (c) => <>{c.origen}<div className="minimo">{c.referencia}</div></> },
    { t: "Respaldo", v: (c) => c.documento_id ? <Link href={`/documentos?q=${encodeURIComponent(c.referencia)}`}>Ver respaldo</Link> : c.anulado ? "" : edita ? <Dialogo boton="Adjuntar" clase="boton chico" titulo={`Respaldo de ${c.referencia}`}><Formulario accion={ac.adjuntarRespaldo.bind(null, c.id, c.proyecto_id)} enviar="Adjuntar"><input type="hidden" name="ref" value={c.referencia} /><Campo nombre="archivo" etiqueta="Archivo" tipo="file" /></Formulario></Dialogo> : <span className="aviso">Falta</span> },
    { t: "Distribución", v: (c) => c.anulado ? <><Estado v="anulada" texto="Anulado" /><div className="minimo">{c.anulado_motivo}</div></> : c.liquidacion_id ? <Estado v="correcto" texto="Distribuido" /> : edita ? <div className="acciones"><BotonAccion accion={ac.distribuir.bind(null, c.aplicacion_id)}>Distribuir</BotonAccion><Dialogo boton="Anular" clase="boton chico texto" titulo={`Anular cobro ${c.referencia}`}><Formulario accion={ac.anularCobro.bind(null, c.id)} enviar="Anular cobro" riesgo><p className="tenue">El cobro quedará en el historial como anulado y la cuota recuperará su saldo.</p><Campo nombre="motivo" etiqueta="Motivo" /></Formulario></Dialogo></div> : <span className="tenue">Por distribuir</span> }]} />;
}
export function TablaPartes({ actor, filas, conProyecto }: { actor: Actor; filas: FilaParte[]; conProyecto?: boolean }) {
  return <Tabla filas={filas} vacio={<Vacio titulo="No hay liquidaciones que mostrar">Se generan al distribuir un cobro real según el acuerdo vigente del proyecto.</Vacio>} columnas={[
    { t: "Participante", v: (p) => <><span className="fuerte">{p.participante}</span><div className="minimo">{conProyecto && <><Link href={`/proyectos/${p.proyecto_id}/finanzas`}>{p.codigo}</Link> · </>}Cuota {p.cuota} · cobro del <Fecha v={p.fecha_cobro} /></div></> },
    { t: "Parte", num: true, v: (p) => <>{formatearPuntos(p.porcentaje)}<div className="minimo">Acuerdo v{p.acuerdo}, base {formatear(p.base_neta, p.moneda)}</div></> }, { t: "Le corresponde", num: true, v: (p) => formatear(p.corresponde, p.moneda) }, { t: "Liquidado", num: true, v: (p) => formatear(p.liquidado, p.moneda) },
    { t: "Situación", v: (p) => Number(p.liquidado) >= Number(p.corresponde) ? <Estado v="pagado" texto="Liquidado" /> : puede(actor, "finanzas.liquidar") ? <Dialogo boton="Registrar pago" clase="boton chico" titulo={`Pago a ${p.participante}`}><Formulario accion={ac.pagarParte.bind(null, p.id)} enviar="Registrar pago"><p className="tenue">Registra solo transferencias ya realizadas.</p><div className="par"><Campo nombre="fecha" etiqueta="Fecha" tipo="date" valor={hoy()} /><Campo nombre="monto" etiqueta={`Importe en ${p.moneda}`} modo="decimal" /></div><Campo nombre="referencia" etiqueta="N.º de comprobante" /></Formulario></Dialogo> : <Estado v="pendiente" texto="Por liquidar" /> }]} />;
}
