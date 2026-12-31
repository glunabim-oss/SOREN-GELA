import { etiqueta, siguientes } from "@/dominio/estados";
import { listarDocumentos } from "@/modulos/documentos";
import { puede } from "@/modulos/nucleo";
import { entregablesDe, fichaProyecto } from "@/modulos/operaciones";
import { Estado, Fecha, Momento, opciones, Seccion, Tabla, Vacio } from "@/ui/base";
import { Campo, Dialogo, Formulario } from "@/ui/cliente";
import { crearEntregable, revisarEntregable } from "@/web/acciones/operaciones";
import { exigirSesion, oNoEncontrado } from "@/web/sesion";
export const metadata = { title: "Entregables" };
export default async function Entregables({ params }: { params: Promise<{ id: string }> }) {
  const { actor } = await exigirSesion("proyectos.leer");
  const { id } = await params;
  const p = await oNoEncontrado(fichaProyecto(actor, id));
  const [lista, docs] = await Promise.all([entregablesDe(actor, id), listarDocumentos(actor, { proyectoId: id, ambito: "proyecto", porPagina: 200 })]);
  const edita = puede(actor, "proyectos.editar") && (p.estado === "en_desarrollo" || p.estado === "congelado");
  return <Seccion titulo="Entregables" nota="Cada cambio queda como una revisión numerada con su autor y observaciones." accion={edita && <Dialogo boton="Agregar entregable" clase="boton principal"><Formulario accion={crearEntregable.bind(null, id)} enviar="Agregar"><Campo nombre="nombre" etiqueta="Nombre" /><Campo nombre="vence" etiqueta="Fecha comprometida" tipo="date" /></Formulario></Dialogo>}>
    <Tabla filas={lista} vacio={<Vacio titulo="Sin entregables">Agrega los documentos, planos o modelos comprometidos con el cliente.</Vacio>} columnas={[{ t: "Entregable", v: (e) => <><span className="fuerte">{e.nombre}</span>{e.documento && <div className="minimo">Documento: {e.documento}</div>}{e.revisiones.length > 0 && <details className="minimo"><summary>{e.revisiones.length === 1 ? "1 revisión" : `${e.revisiones.length} revisiones`}</summary><ul>{e.revisiones.map((r) => <li key={r.numero}>{r.numero}. {etiqueta(r.resultado)}{r.observaciones && `: ${r.observaciones}`} ({r.autor}, <Momento v={r.fecha} />)</li>)}</ul></details>}</> }, { t: "Comprometido", v: (e) => <Fecha v={e.vence} vence={e.estado !== "aprobado" && e.estado !== "entregado"} /> }, { t: "Estado", v: (e) => <Estado v={e.estado} /> },
      ...(edita ? [{ t: "Acciones", v: (e: (typeof lista)[number]) => <Dialogo boton="Registrar revisión" clase="boton chico" titulo={e.nombre}><Formulario accion={revisarEntregable.bind(null, e.id)} enviar="Registrar"><Campo nombre="estado" etiqueta="Resultado" tipo="select" opciones={opciones(siguientes("entregable", e.estado))} /><Campo nombre="observaciones" etiqueta="Observaciones" tipo="textarea" /><Campo nombre="documentoId" etiqueta="Documento asociado" tipo="select" vacio={e.documento ? "Mantener el actual" : "Ninguno"} opciones={docs.filas.map((d) => ({ v: d.id, t: d.titulo }))} /></Formulario></Dialogo> }] : [])]} /></Seccion>;
}
