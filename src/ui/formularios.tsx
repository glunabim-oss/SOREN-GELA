import Link from "next/link";
import { notFound } from "next/navigation";
import { formatear, formatearCampo } from "@/dominio/dinero";
import { hoy } from "@/dominio/fechas";
import { clientesParaProyecto } from "@/modulos/adjudicacion";
import { impuestoPredeterminado, opcionesClientes, rioComercial } from "@/modulos/comercial";
import { listarCuotas, listarLiquidaciones, listarParticipantes } from "@/modulos/finanzas";
import { type Actor, listarPersonas, puede } from "@/modulos/nucleo";
import { indiceProyectos, listarPlantillas } from "@/modulos/operaciones";
import * as com from "@/web/acciones/comercial";
import * as fin from "@/web/acciones/finanzas";
import * as ope from "@/web/acciones/operaciones";
import { opciones, personas, uno, Vacio, type Params } from "./base";
import { Campo, Formulario } from "./cliente";
import { CamposCliente, CamposOportunidad, CamposPresupuesto } from "./comercial";
import { CREAR, type QueCrear } from "./crear";
import { ElegirCuota, ElegirParte } from "./crear-cliente";
import { CamposTarea } from "./tareas";
import { NOMBRE_GASTO } from "./tablero/definiciones";

const MONEDAS = ["CLP", "UF", "USD"].map((m) => ({ v: m, t: m }));
export const esCreable = (q: string): q is QueCrear => Object.hasOwn(CREAR, q);
export function permitido(a: Actor, q: string) { if (!esCreable(q)) notFound(); return puede(a, CREAR[q].permiso) && (q !== "tarea-general" || puede(a, "direccion.leer")) ? CREAR[q] : null; }
const abiertos = async (a: Actor) => (await indiceProyectos(a)).filter((p) => p.estado === "en_desarrollo" || p.estado === "congelado").map((p) => ({ v: p.id, t: `${p.codigo} · ${p.nombre}` }));

/** El formulario de cada cosa que se puede ingresar. Es el mismo en la hoja lateral y como página. */
export async function FormularioCrear({ actor, que, params }: { actor: Actor; que: QueCrear; params: Params }) {
  const previo = (k: string) => uno(params, k);
  switch (que) {
    case "cliente": return <Formulario accion={com.crearCliente} enviar="Crear cliente"><CamposCliente /></Formulario>;
    case "oportunidad": {
      const [clientes, gente] = await Promise.all([opcionesClientes(actor), listarPersonas(actor)]);
      if (!clientes.length) return <Vacio titulo="Primero falta el cliente">Una oportunidad siempre es de alguien. <Link href="/crear/cliente" replace>Crear un cliente</Link></Vacio>;
      return <Formulario accion={com.crearOportunidad} enviar="Crear oportunidad"><input type="hidden" name="$rio" value="on" /><Campo nombre="clienteId" etiqueta="Cliente" tipo="select" vacio="Elige un cliente" valor={previo("cliente")} opciones={personas(clientes)} /><CamposOportunidad gente={gente} /></Formulario>;
    }
    case "presupuesto": case "seguimiento": {
      const [rio, impuesto] = await Promise.all([rioComercial(actor), impuestoPredeterminado(actor)]);
      if (!rio.oportunidades.length) return <Vacio titulo="No hay oportunidades abiertas"><Link href="/crear/oportunidad" replace>Crear una oportunidad</Link></Vacio>;
      const cual = <Campo nombre="oportunidadId" etiqueta="Oportunidad" tipo="select" vacio="Elige una oportunidad" valor={previo("oportunidad")} opciones={rio.oportunidades.map((o) => ({ v: o.id, t: `${o.nombre} · ${o.cliente}` }))} />;
      return que === "presupuesto" ? <Formulario accion={com.crearPresupuestoDe} enviar="Guardar borrador">{cual}<CamposPresupuesto impuesto={impuesto} /></Formulario>
        : <Formulario accion={com.seguirOportunidad} enviar="Registrar">{cual}<Campo nombre="detalle" etiqueta="Qué se conversó" tipo="textarea" /><div className="par"><Campo nombre="proximaAccion" etiqueta="Próxima acción" /><Campo nombre="proximaFecha" etiqueta="Fecha" tipo="date" /></div></Formulario>;
    }
    case "proyecto": {
      const [clientes, gente, plantillas] = await Promise.all([clientesParaProyecto(actor), listarPersonas(actor), listarPlantillas(actor)]);
      if (!clientes.length) return <Vacio titulo="Primero falta el cliente">{puede(actor, "comercial.editar") ? <Link href="/crear/cliente" replace>Crear un cliente</Link> : "Pide a Comercial que lo agregue a la cartera."}</Vacio>;
      return <Formulario accion={ope.crearProyecto} enviar="Ingresar proyecto"><Campo nombre="nombre" etiqueta="Nombre del proyecto" /><Campo nombre="clienteId" etiqueta="Cliente" tipo="select" vacio="Elige un cliente" opciones={personas(clientes)} />
        <div className="par"><Campo nombre="tipo" etiqueta="Tipo" tipo="select" valor="proyecto" opciones={opciones(["proyecto", "ejecucion", "mantencion"])} /><Campo nombre="codigo" etiqueta="ID" placeholder="Automático" ayuda="Escríbelo si ya tiene uno. No se aceptan repetidos." /></div>
        <div className="par"><Campo nombre="inicio" etiqueta="Inicio" tipo="date" valor={hoy()} /><Campo nombre="terminoPrevisto" etiqueta="Término previsto" tipo="date" /></div>
        <Campo nombre="responsableId" etiqueta="Responsable" tipo="select" vacio="Sin asignar" opciones={personas(gente)} /><Campo nombre="plantillaVersionId" etiqueta="Plantilla de trabajo" tipo="select" vacio="Sin plantilla" valor={plantillas[0]?.version_id} ayuda="Trae las fases y tareas: son los pisos del proyecto en la obra." opciones={plantillas.map((x) => ({ v: x.version_id, t: `${x.nombre} v${x.version}` }))} /><Campo nombre="alcance" etiqueta="Alcance" tipo="textarea" /></Formulario>;
    }
    case "tarea": case "entregable": {
      const [proyectos, gente] = await Promise.all([abiertos(actor), listarPersonas(actor)]);
      if (!proyectos.length) return <Vacio titulo="No hay proyectos abiertos">Las tareas y los entregables pertenecen a un proyecto en desarrollo.</Vacio>;
      const cual = <Campo nombre="proyectoId" etiqueta="Proyecto" tipo="select" vacio="Elige un proyecto" valor={previo("proyecto")} opciones={proyectos} />;
      return que === "tarea" ? <Formulario accion={ope.crearTareaDe} enviar="Crear tarea">{cual}<CamposTarea gente={gente} /></Formulario>
        : <Formulario accion={ope.crearEntregableDe} enviar="Agregar entregable">{cual}<Campo nombre="nombre" etiqueta="Entregable" placeholder="Ej.: Planos de detalle" /><Campo nombre="vence" etiqueta="Fecha comprometida" tipo="date" /></Formulario>;
    }
    case "pago": {
      const { filas } = await listarCuotas(actor, { estado: "por_cobrar", porPagina: 500 });
      if (!filas.length) return <Vacio titulo="No hay cuotas por cobrar"><Link href="/crear/cuota" replace>Agregar una cuota</Link></Vacio>;
      return <Formulario accion={fin.registrarPago} enviar="Registrar pago"><ElegirCuota dia={hoy()} inicial={previo("cuota")} cuotas={filas.map((q) => ({ id: q.id, proyectoId: q.proyecto_id, moneda: q.moneda, texto: `${q.codigo} · ${q.proyecto}, cuota ${q.numero}`, pendiente: formatear(q.pendiente, q.moneda), sugerido: q.moneda === "UF" ? "" : formatearCampo(q.pendiente) }))} /></Formulario>;
    }
    case "cuota": {
      const [proyectos, impuesto] = await Promise.all([abiertos(actor), impuestoPredeterminado(actor)]);
      if (!proyectos.length) return <Vacio titulo="No hay proyectos abiertos">Una cuota pertenece a un proyecto.</Vacio>;
      return <Formulario accion={fin.crearCuota} enviar="Agregar cuota"><Campo nombre="proyectoId" etiqueta="Proyecto" tipo="select" vacio="Elige un proyecto" valor={previo("proyecto")} opciones={proyectos} /><Campo nombre="descripcion" etiqueta="Descripción" placeholder="Ej.: Anticipo, adicional de obra" />
        <div className="par"><Campo nombre="moneda" etiqueta="Moneda" tipo="select" opciones={MONEDAS} /><Campo nombre="neto" etiqueta="Neto" modo="decimal" /></div><div className="par"><Campo nombre="impuestoPuntos" etiqueta="Impuesto (%)" modo="decimal" valor={formatearCampo(impuesto)} /><Campo nombre="fechaPrevista" etiqueta="Fecha prevista" tipo="date" /></div></Formulario>;
    }
    case "liquidacion": {
      const { filas } = await listarLiquidaciones(actor, { pendientes: true, porPagina: 500 });
      if (!filas.length) return <Vacio titulo="No hay pagos pendientes a participantes">Aparecen al distribuir un cobro según el acuerdo del proyecto.</Vacio>;
      return <Formulario accion={fin.pagarParteDe} enviar="Registrar pago"><ElegirParte dia={hoy()} inicial={previo("parte") ?? previo("participante")} partes={filas.map((p) => ({ id: p.id, participanteId: p.participante_id, moneda: p.moneda, texto: `${p.participante} · ${p.codigo}, cuota ${p.cuota}`, pendiente: formatear(p.pendiente, p.moneda), sugerido: formatearCampo(p.pendiente) }))} /></Formulario>;
    }
    case "gasto": {
      const [proyectos, participantes] = await Promise.all([abiertos(actor), listarParticipantes(actor)]);
      return <Formulario accion={fin.crearGasto} enviar="Registrar gasto"><div className="par"><Campo nombre="tipo" etiqueta="Tipo" tipo="select" valor={previo("tipo")} opciones={Object.entries(NOMBRE_GASTO).map(([v, t]) => ({ v, t }))} /><Campo nombre="concepto" etiqueta="Concepto" /></div><div className="par"><Campo nombre="moneda" etiqueta="Moneda" tipo="select" opciones={MONEDAS} /><Campo nombre="monto" etiqueta="Importe" modo="decimal" /></div>
        <div className="par"><Campo nombre="fecha" etiqueta="Fecha del gasto" tipo="date" valor={hoy()} /><Campo nombre="vence" etiqueta="Vence" tipo="date" /></div><Campo nombre="proyectoId" etiqueta="Proyecto" tipo="select" vacio="Sin proyecto" opciones={proyectos} /><Campo nombre="participanteId" etiqueta="Reembolsar a" tipo="select" vacio="No aplica" opciones={personas(participantes)} /></Formulario>;
    }
    case "tarea-general": return <Formulario accion={ope.crearTarea.bind(null, null)} enviar="Crear tarea"><CamposTarea gente={await listarPersonas(actor)} /></Formulario>;
  }
}
