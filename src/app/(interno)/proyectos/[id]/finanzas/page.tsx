import { formatear, formatearCampo, formatearPuntos, type Moneda } from "@/dominio/dinero";
import { hoy } from "@/dominio/fechas";
import { acuerdosDe, listarCobros, listarCuotas, listarLiquidaciones, listarParticipantes, resumenProyecto } from "@/modulos/finanzas";
import { puede } from "@/modulos/nucleo";
import { Fecha, Seccion, Tabla, Vacio } from "@/ui/base";
import { Campo, Dialogo, EditorReparto, Formulario } from "@/ui/cliente";
import { TablaCobros, TablaCuotas, TablaPartes } from "@/ui/finanzas";
import { crearAcuerdo } from "@/web/acciones/finanzas";
import { exigirSesion, oNoEncontrado } from "@/web/sesion";
export const metadata = { title: "Finanzas del proyecto" };
export default async function Finanzas({ params }: { params: Promise<{ id: string }> }) {
  const { actor } = await exigirSesion("finanzas.leer");
  const { id } = await params;
  const r = await oNoEncontrado(resumenProyecto(actor, id));
  const [cuotas, cobros, partes, acuerdos, participantes] = await Promise.all([listarCuotas(actor, { proyectoId: id, porPagina: 100 }), listarCobros(actor, { proyectoId: id, porPagina: 100 }), listarLiquidaciones(actor, { proyectoId: id, porPagina: 200 }), acuerdosDe(actor, id), listarParticipantes(actor)]);
  const lineas = [
    ...(r.presupuesto ? [{ id: "p", c: "Presupuestado", n: `Total aprobado, versión ${r.presupuesto.version}`, m: r.presupuesto.moneda, v: r.presupuesto.total }] : []),
    ...r.cuotas.flatMap((x) => [{ id: `a${x.moneda}`, c: "Pactado en cuotas", n: "Compromiso del cliente", m: x.moneda, v: x.pactado }, { id: `b${x.moneda}`, c: "Cobrado", n: "Recibido y respaldado por cobros", m: x.moneda, v: x.cobrado }, { id: `c${x.moneda}`, c: "Pendiente", n: "Pactado menos cobrado", m: x.moneda, v: x.pendiente }]),
    ...r.reparto.flatMap((x) => [{ id: `d${x.moneda}`, c: "Corresponde a participantes", n: "Neto de los cobros ya distribuidos", m: x.moneda, v: x.corresponde }, { id: `e${x.moneda}`, c: "Liquidado", n: "Pagado efectivamente a participantes", m: x.moneda, v: x.liquidado }]),
    ...r.gastos.map((x) => ({ id: `g${x.moneda}`, c: "Gastos pagados", n: Number(x.pendiente) ? `Además, ${formatear(x.pendiente, x.moneda)} por pagar` : "Gastos asociados al proyecto", m: x.moneda, v: x.pagado })),
  ];
  const vigente = acuerdos.find((a) => a.vigente_desde <= hoy());
  return <div className="pila-g"><Seccion titulo="Resumen" nota="No se informa rentabilidad: los costos registrados aún no son completos."><Tabla filas={lineas} vacio={<Vacio titulo="Sin información financiera">Este proyecto no tiene presupuesto ni cuotas en SOREN.</Vacio>} columnas={[{ t: "Concepto", v: (l) => <><span className="fuerte">{l.c}</span><div className="minimo">{l.n}</div></> }, { t: "Importe", num: true, v: (l) => formatear(l.v, l.m as Moneda) }]} /></Seccion>
    <Seccion titulo="Cuotas pactadas"><TablaCuotas actor={actor} filas={cuotas.filas} /></Seccion><Seccion titulo="Cobros reales"><TablaCobros actor={actor} filas={cobros.filas} /></Seccion>
    <Seccion titulo="Acuerdo de reparto" nota="Se aplica el acuerdo vigente en la fecha de cada cobro. Cambiarlo no altera lo ya distribuido." accion={puede(actor, "finanzas.editar") && <Dialogo boton={acuerdos.length ? "Nueva versión" : "Definir acuerdo"} titulo="Acuerdo de reparto">{participantes.length ? <Formulario accion={crearAcuerdo.bind(null, id)} enviar="Guardar acuerdo" limpiar={false}><Campo nombre="vigenteDesde" etiqueta="Vigente desde" tipo="date" valor={hoy()} /><EditorReparto participantes={participantes} inicial={acuerdos[0]?.partes.map((p) => ({ participanteId: participantes.find((x) => x.nombre === p.participante)?.id ?? "", porcentaje: formatearCampo(p.porcentaje) })) ?? []} /><Campo nombre="notas" etiqueta="Notas" /></Formulario> : <p>Primero agrega los participantes desde Finanzas, Liquidaciones.</p>}</Dialogo>}>
      <Tabla filas={acuerdos} vacio={<Vacio titulo="Sin acuerdo de reparto">Es necesario para distribuir los cobros entre participantes.</Vacio>} columnas={[{ t: "Versión", v: (a) => <span className="fuerte">v{a.version}{a.id === vigente?.id && " (vigente)"}</span> }, { t: "Vigencia", v: (a) => <>Desde <Fecha v={a.vigente_desde} />{a.vigente_hasta && <> hasta <Fecha v={a.vigente_hasta} /></>}</> }, { t: "Distribución", v: (a) => a.partes.map((p) => <div key={p.participante}>{p.participante}: {formatearPuntos(p.porcentaje)}</div>) }, { t: "Notas", v: (a) => a.notas ?? "" }]} /></Seccion>
    <Seccion titulo="Liquidaciones"><TablaPartes actor={actor} filas={partes.filas} /></Seccion></div>;
}
