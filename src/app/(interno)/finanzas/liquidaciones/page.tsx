import { listarLiquidaciones, listarParticipantes } from "@/modulos/finanzas";
import { puede } from "@/modulos/nucleo";
import { Encabezado, entero, Filtros, Paginacion, personas, uno, type Params } from "@/ui/base";
import { Campo, Dialogo, Formulario } from "@/ui/cliente";
import { TablaPartes } from "@/ui/finanzas";
import { crearParticipante } from "@/web/acciones/finanzas";
import { exigirSesion } from "@/web/sesion";
export const metadata = { title: "Liquidaciones" };
export default async function Liquidaciones({ searchParams }: { searchParams: Promise<Params> }) {
  const { actor } = await exigirSesion("finanzas.leer");
  const p = await searchParams;
  const [r, participantes] = await Promise.all([listarLiquidaciones(actor, { participanteId: uno(p, "participante"), pendientes: uno(p, "pendientes") === "1", pagina: entero(p) }), listarParticipantes(actor)]);
  return <><Encabezado titulo="Liquidaciones internas" descripcion="Lo que corresponde a cada participante según el acuerdo del proyecto, y lo que ya se le pagó."><Dialogo boton="Participantes"><ul className="lista">{participantes.map((x) => <li key={x.id}><div className="fila"><span>{x.nombre}</span><span className="tenue menor">{x.tipo === "empresa" ? "Empresa" : "Persona"}</span></div></li>)}</ul>{puede(actor, "finanzas.editar") && <Formulario accion={crearParticipante} enviar="Agregar participante"><div className="par"><Campo nombre="nombre" etiqueta="Nombre" /><Campo nombre="tipo" etiqueta="Tipo" tipo="select" opciones={[{ v: "persona", t: "Persona" }, { v: "empresa", t: "Empresa" }]} /></div></Formulario>}</Dialogo></Encabezado>
    <Filtros ruta="/finanzas/liquidaciones" params={p} selectores={[{ nombre: "participante", etiqueta: "Participante", todos: "Todos los participantes", opciones: personas(participantes) }, { nombre: "pendientes", etiqueta: "Situación", todos: "Pagadas y pendientes", opciones: [{ v: "1", t: "Solo pendientes" }] }]} />
    <TablaPartes actor={actor} filas={r.filas} conProyecto /><Paginacion p={r} ruta="/finanzas/liquidaciones" params={p} /></>;
}
