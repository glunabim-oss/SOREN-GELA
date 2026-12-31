import { listarTrabajos, NOMBRE_TRABAJO } from "@/modulos/trabajos";
import { puede } from "@/modulos/nucleo";
import { Encabezado, entero, Estado, Filtros, Momento, opciones, Paginacion, Tabla, uno, Vacio, type Params } from "@/ui/base";
import { BotonAccion } from "@/ui/cliente";
import { descartarTrabajo, evaluarAhora, reintentarTrabajo } from "@/web/acciones/direccion";
import { exigirSesion } from "@/web/sesion";
export const metadata = { title: "Automatizaciones" };
export default async function Automatizaciones({ searchParams }: { searchParams: Promise<Params> }) {
  const { actor } = await exigirSesion("direccion.leer");
  const p = await searchParams, r = await listarTrabajos(actor, { estado: uno(p, "estado"), pagina: entero(p) });
  return <><Encabezado titulo="Automatizaciones" descripcion="Cada ejecución, su resultado y los errores que necesitan a una persona. Las alertas se evalúan cada hora."><BotonAccion clase="boton" accion={evaluarAhora}>Evaluar alertas ahora</BotonAccion></Encabezado>
    <Filtros ruta="/direccion/automatizaciones" params={p} selectores={[{ nombre: "estado", etiqueta: "Estado", todos: "Todos los estados", opciones: opciones(["en_cola", "ejecutando", "correcto", "revision_manual", "descartado"]) }]} />
    <Tabla filas={r.filas} vacio={<Vacio titulo="Sin ejecuciones">Aparecerán cuando el proceso de automatización esté en marcha.</Vacio>} columnas={[{ t: "Proceso", v: (j) => <span className="fuerte">{NOMBRE_TRABAJO[j.tipo] ?? j.tipo}</span> }, { t: "Creado", v: (j) => <Momento v={j.creado} /> }, { t: "Estado", v: (j) => <Estado v={j.estado} /> }, { t: "Intentos", num: true, v: (j) => `${j.intentos} de ${j.max_intentos}` }, { t: "Resultado", v: (j) => j.ultimo_error ? <span className="peligro">{j.ultimo_error}</span> : (j.resultado ?? "") }, { t: "Acciones", v: (j) => j.estado === "revision_manual" && puede(actor, "direccion.aprobar") && <div className="acciones"><BotonAccion accion={reintentarTrabajo.bind(null, j.id)}>Reintentar</BotonAccion><BotonAccion clase="boton chico texto" accion={descartarTrabajo.bind(null, j.id)}>Descartar</BotonAccion></div> }]} /><Paginacion p={r} ruta="/direccion/automatizaciones" params={p} /></>;
}
