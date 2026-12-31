import Link from "next/link";
import { formatear } from "@/dominio/dinero";
import { claves, etiqueta, GASTO, siguientes } from "@/dominio/estados";
import { hoy } from "@/dominio/fechas";
import { listarGastos, listarParticipantes } from "@/modulos/finanzas";
import { puede } from "@/modulos/nucleo";
import { listarProyectos } from "@/modulos/operaciones";
import { Encabezado, entero, Estado, Fecha, Filtros, opciones, Paginacion, personas, Tabla, uno, Vacio, type Params } from "@/ui/base";
import { BotonAccion, Campo, Dialogo, Formulario } from "@/ui/cliente";
import * as ac from "@/web/acciones/finanzas";
import { exigirSesion } from "@/web/sesion";
export const metadata = { title: "Gastos y rendiciones" };
const TIPOS = [{ v: "proyecto", t: "Gasto de proyecto" }, { v: "fijo", t: "Gasto fijo" }, { v: "rendicion", t: "Rendición por reembolsar" }];
export default async function Gastos({ searchParams }: { searchParams: Promise<Params> }) {
  const { actor } = await exigirSesion("finanzas.leer");
  const p = await searchParams, edita = puede(actor, "finanzas.editar");
  const [r, participantes, proyectos] = await Promise.all([listarGastos(actor, { q: uno(p, "q"), tipo: uno(p, "tipo"), estado: uno(p, "estado"), pagina: entero(p) }), listarParticipantes(actor), listarProyectos(actor, { porPagina: 300 })]);
  return <><Encabezado titulo="Gastos, rendiciones y gastos fijos" descripcion="Un gasto llega a caja solo cuando se registra su pago.">{edita && <Dialogo boton="Registrar gasto" clase="boton principal"><Formulario accion={ac.crearGasto} enviar="Registrar gasto"><div className="par"><Campo nombre="tipo" etiqueta="Tipo" tipo="select" opciones={TIPOS} /><Campo nombre="concepto" etiqueta="Concepto" /></div><div className="par"><Campo nombre="moneda" etiqueta="Moneda" tipo="select" opciones={["CLP", "UF", "USD"].map((m) => ({ v: m, t: m }))} /><Campo nombre="monto" etiqueta="Importe" modo="decimal" /></div><div className="par"><Campo nombre="fecha" etiqueta="Fecha del gasto" tipo="date" valor={hoy()} /><Campo nombre="vence" etiqueta="Vence" tipo="date" /></div><div className="par"><Campo nombre="proyectoId" etiqueta="Proyecto" tipo="select" vacio="Sin proyecto" opciones={proyectos.filas.map((x) => ({ v: x.id, t: `${x.codigo} · ${x.nombre}` }))} /><Campo nombre="participanteId" etiqueta="Reembolsar a" tipo="select" vacio="No aplica" opciones={personas(participantes)} /></div></Formulario></Dialogo>}</Encabezado>
    <Filtros ruta="/finanzas/gastos" params={p} busca="Buscar por concepto" selectores={[{ nombre: "tipo", etiqueta: "Tipo", todos: "Todos los tipos", opciones: TIPOS }, { nombre: "estado", etiqueta: "Estado", todos: "Todos los estados", opciones: opciones(claves(GASTO)) }]} />
    <Tabla filas={r.filas} vacio={<Vacio titulo="No hay gastos que mostrar">Registra gastos de proyecto, gastos fijos o rendiciones por reembolsar.</Vacio>} columnas={[{ t: "Concepto", v: (g) => <><span className="fuerte">{g.concepto}</span><div className="minimo">{TIPOS.find((t) => t.v === g.tipo)!.t}{g.participante && ` · ${g.participante}`}{g.codigo && <> · <Link href={`/proyectos/${g.proyecto_id}`}>{g.codigo}</Link></>}</div></> }, { t: "Fecha", v: (g) => <Fecha v={g.fecha} /> }, { t: "Vence", v: (g) => <Fecha v={g.vence} vence={g.estado !== "pagado" && g.estado !== "rechazado"} /> }, { t: "Importe", num: true, v: (g) => formatear(g.monto, g.moneda) }, { t: "Estado", v: (g) => <><Estado v={g.estado} />{g.pagado_fecha && <div className="minimo"><Fecha v={g.pagado_fecha} /> · {g.pagado_referencia}</div>}</> },
      ...(edita ? [{ t: "Acciones", v: (g: (typeof r.filas)[number]) => <div className="acciones">{siguientes("gasto", g.estado).map((e) => e === "pagado" ? <Dialogo key={e} boton="Registrar pago" clase="boton chico" titulo={`Pago de ${g.concepto}`}><Formulario accion={ac.pagarGasto.bind(null, g.id)} enviar="Registrar pago"><div className="par"><Campo nombre="fecha" etiqueta="Fecha de pago" tipo="date" valor={hoy()} /><Campo nombre="referencia" etiqueta="N.º de comprobante" /></div></Formulario></Dialogo> : <BotonAccion key={e} accion={ac.moverGasto.bind(null, g.id, e)} clase={`boton chico ${e === "rechazado" ? "texto" : ""}`}>{e === "aprobado" ? "Aprobar" : e === "rechazado" ? "Rechazar" : etiqueta(e)}</BotonAccion>)}</div> }] : [])]} /><Paginacion p={r} ruta="/finanzas/gastos" params={p} /></>;
}
