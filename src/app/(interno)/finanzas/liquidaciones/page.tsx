import { listarParticipantes } from "@/modulos/finanzas";
import { puede } from "@/modulos/nucleo";
import { Encabezado, uno, type Params } from "@/ui/base";
import { Campo, Dialogo, Formulario } from "@/ui/cliente";
import { EnPanel, PanelLiquidacion } from "@/ui/paneles";
import { tableroLiquidaciones } from "@/ui/tablero/definiciones";
import { Tablero } from "@/ui/tablero/tablero";
import { crearParticipante } from "@/web/acciones/finanzas";
import { exigirSesion } from "@/web/sesion";
export const metadata = { title: "Liquidación interna" };
export default async function Liquidaciones({ searchParams }: { searchParams: Promise<Params> }) {
  const { actor } = await exigirSesion("finanzas.leer"), p = await searchParams;
  const [datos, participantes] = await Promise.all([tableroLiquidaciones(actor, { pendientes: uno(p, "pendientes") === "1" }), listarParticipantes(actor)]);
  return <><Encabezado titulo="Liquidación interna" descripcion="Cada cobro distribuido y, al desplegarlo, lo que corresponde y se pagó a cada participante.">
      <Dialogo boton="Participantes"><ul className="lista">{participantes.map((x) => <li key={x.id}><div className="fila"><span>{x.nombre}</span><span className="tenue menor">{x.tipo === "empresa" ? "Empresa" : "Persona"}</span></div></li>)}</ul>{puede(actor, "finanzas.editar") && <Formulario accion={crearParticipante} enviar="Agregar participante"><div className="par"><Campo nombre="nombre" etiqueta="Nombre" /><Campo nombre="tipo" etiqueta="Tipo" tipo="select" opciones={[{ v: "persona", t: "Persona" }, { v: "empresa", t: "Empresa" }]} /></div></Formulario>}</Dialogo></Encabezado>
    <Tablero datos={datos} /><EnPanel id={uno(p, "elemento")} de={(id) => <PanelLiquidacion actor={actor} id={id} />} /></>;
}
