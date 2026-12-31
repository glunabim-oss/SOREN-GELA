import { hoy } from "@/dominio/fechas";
import { listarParticipantes } from "@/modulos/finanzas";
import { puede } from "@/modulos/nucleo";
import { listarProyectos } from "@/modulos/operaciones";
import { crearGasto } from "@/web/acciones/finanzas";
import { exigirSesion } from "@/web/sesion";
import { Encabezado, personas, uno, type Params } from "./base";
import { Campo, Dialogo, Formulario } from "./cliente";
import { EnPanel, PanelGasto } from "./paneles";
import { NOMBRE_GASTO, tableroGastos, type TipoGasto } from "./tablero/definiciones";
import { Tablero } from "./tablero/tablero";

/** Tres tableros sobre los mismos gastos: todos, rendiciones y gastos fijos. */
export async function PaginaGastos({ tipo, titulo, descripcion, boton, searchParams }: { tipo?: TipoGasto; titulo: string; descripcion: string; boton: string; searchParams: Promise<Params> }) {
  const { actor } = await exigirSesion("finanzas.leer"), p = await searchParams;
  const [datos, participantes, proyectos] = await Promise.all([tableroGastos(actor, tipo, { q: uno(p, "q") }), listarParticipantes(actor), listarProyectos(actor, { porPagina: 500 })]);
  return <><Encabezado titulo={titulo} descripcion={descripcion} />
    <Tablero datos={datos} nuevo={puede(actor, "finanzas.editar") && <Dialogo boton={boton} clase="boton principal"><Formulario accion={crearGasto} enviar="Registrar">
      <div className="par">{tipo ? <input type="hidden" name="tipo" value={tipo} /> : <Campo nombre="tipo" etiqueta="Tipo" tipo="select" opciones={Object.entries(NOMBRE_GASTO).map(([v, t]) => ({ v, t }))} />}<Campo nombre="concepto" etiqueta="Concepto" /></div>
      <div className="par"><Campo nombre="moneda" etiqueta="Moneda" tipo="select" opciones={["CLP", "UF", "USD"].map((m) => ({ v: m, t: m }))} /><Campo nombre="monto" etiqueta="Importe" modo="decimal" /></div>
      <div className="par"><Campo nombre="fecha" etiqueta="Fecha del gasto" tipo="date" valor={hoy()} /><Campo nombre="vence" etiqueta="Vence" tipo="date" /></div>
      {tipo !== "fijo" && <div className="par"><Campo nombre="proyectoId" etiqueta="Proyecto" tipo="select" vacio="Sin proyecto" opciones={proyectos.filas.map((x) => ({ v: x.id, t: `${x.codigo} · ${x.nombre}` }))} /><Campo nombre="participanteId" etiqueta="Reembolsar a" tipo="select" vacio="No aplica" opciones={personas(participantes)} /></div>}</Formulario></Dialogo>} />
    <EnPanel id={uno(p, "elemento")} de={(id) => <PanelGasto actor={actor} id={id} />} /></>;
}
