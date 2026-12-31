import Form from "next/form";
import { ALERTAS_TECNICAS, type ClaveAlerta, SEVERIDADES } from "@/dominio/alertas-tecnicas";
import { ESTADOS_DESPLIEGUE } from "@/dominio/entregas";
import { CATALOGO, type CodigoError } from "@/dominio/errores";
import { puede } from "@/modulos/nucleo";
import { panelSoporte, rastrear } from "@/modulos/soporte";
import { NOMBRE_TRABAJO, REINTENTOS_MANUALES } from "@/modulos/trabajos";
import { Encabezado, Estado, Momento, Seccion, Tabla, uno, Vacio, type Params } from "@/ui/base";
import { BotonAccion, Campo, Dialogo, Formulario } from "@/ui/cliente";
import { reintentarTrabajo } from "@/web/acciones/direccion";
import { atenderIncidente } from "@/web/acciones/soporte";
import { exigirSesion } from "@/web/sesion";
export const metadata = { title: "Soporte técnico" };

const PROCESO: Record<string, string> = { gestion: "Gestión", portal: "Portal del cliente", worker: "Automatizaciones" };
const NIVEL: Record<string, string> = { critica: "Crítica", alta: "Alta", media: "Media" };
const PROCEDIMIENTOS = { "caida-del-servicio": "Caída del servicio", "base-de-datos-no-disponible": "Base de datos no disponible", "almacenamiento-no-disponible": "Almacenamiento no disponible", "worker-detenido": "Worker detenido", "disco-lleno": "Disco lleno", "error-de-permisos": "Error de permisos", "cobro-inconsistente": "Cobro inconsistente", "despliegue-fallido": "Despliegue fallido", restauracion: "Restauración", "acceso-no-autorizado": "Acceso no autorizado" };
const hace = (s: number) => (s < 90 ? `${s} s` : s < 5400 ? `${Math.round(s / 60)} min` : s < 172800 ? `${Math.round(s / 3600)} h` : `${Math.round(s / 86400)} días`);
const corta = (c: string | null) => c && <a className="mono" href={`/soporte?codigo=${c}#rastreo`}>{c.slice(0, 8)}</a>;
const si = (v: boolean) => <Estado v={v ? "correcto" : "revision_manual"} texto={v ? "Responde" : "No responde"} />;

export default async function Soporte({ searchParams }: { searchParams: Promise<Params> }) {
  const { actor } = await exigirSesion("soporte.diagnosticar");
  const codigo = uno(await searchParams, "codigo"), [p, r] = [await panelSoporte(actor), codigo ? await rastrear(actor, codigo) : undefined];
  const { instalacion: i, procesos, cola, respaldo } = p.estado, revision = /^[0-9a-f]{7,40}$/.test(i.revision) ? i.revision : "main";
  const guia = (x: string) => `https://github.com/glunabim-oss/SOREN-GELA/blob/${revision}/docs/procedimientos/${x}.md`;
  const m = procesos.toSorted((a, b) => a.segundos - b.segundos).find((x) => x.detalle.recursos)?.detalle.recursos, conCasos = p.consistencia.filter((x) => x.casos);
  const vigilando = procesos.some((x) => x.tipo === "worker" && x.segundos <= 180 && !x.detenido);
  return <>
    <Encabezado titulo="Soporte técnico" descripcion={`Versión ${i.version}, revisión ${revision === "main" ? "sin identificar" : revision.slice(0, 12)}, ambiente de ${i.ambiente}.`}><form action="/soporte/paquete" method="post"><button className="boton">Descargar diagnóstico</button></form></Encabezado>

    <Seccion titulo="Ahora" nota={p.canal ? undefined : "No hay un canal de avisos configurado: las alertas solo se ven aquí."}>
      {p.actuales.length ? <Tabla filas={p.actuales.map((x) => ({ id: x.clave + x.detalle, ...x, ...ALERTAS_TECNICAS[x.clave] }))} vacio={null} columnas={[{ t: "Qué ocurre", v: (x) => <span className="fuerte">{x.titulo}</span> }, { t: "Detalle", v: (x) => x.detalle }, { t: "Severidad", v: (x) => <Estado v={x.severidad} texto={NIVEL[x.severidad]} /> }, { t: "Qué hacer", v: (x) => <a href={guia(x.procedimiento)} target="_blank" rel="noreferrer">Ver procedimiento</a> }]} />
        : <Vacio titulo="Sin problemas detectados">{vigilando ? "Las condiciones se evalúan cada minuto." : "Es el resultado al abrir esta página. El worker no está en marcha, así que nadie las vigila ni avisará."}</Vacio>}
    </Seccion>

    <Seccion titulo="Versión instalada">
      <dl className="datos"><dt>Versión</dt><dd>{i.version}</dd><dt>Commit</dt><dd className="mono">{i.revision === "sin-identificar" ? "Sin identificar" : i.revision}</dd><dt>Construida</dt><dd>{p.artefacto.construida ? <Momento v={p.artefacto.construida} /> : "En este equipo"}</dd><dt>Imagen</dt><dd className="mono cortable">{p.artefacto.digest ?? "Sin publicar"}</dd>
        <dt>Esquema</dt><dd>{p.estado.esquema.base === p.estado.esquema.codigo ? `${p.estado.esquema.base} migraciones, al día` : `La base tiene ${p.estado.esquema.base} y esta versión trae ${p.estado.esquema.codigo}`}. Última: <span className="mono">{p.estado.esquema.ultima}</span></dd></dl>
    </Seccion>

    <Seccion titulo="Actualizaciones" nota="Las instala un proceso del servidor. SOREN solo muestra lo que ese proceso informa.">
      <Tabla filas={p.despliegues} vacio={<Vacio titulo="Ninguna registrada" />} columnas={[{ t: "Versión", v: (x) => <><span className="fuerte">{x.version}</span>{x.anterior && <span className="menor tenue"> desde {x.anterior}</span>}</> }, { t: "Estado", v: (x) => <Estado v={x.estado} texto={ESTADOS_DESPLIEGUE[x.estado]} /> }, { t: "Detalle", v: (x) => <span className="menor">{x.detalle}</span> }, { t: "Origen", v: (x) => (x.origen === "manual" ? "Una persona" : "Automática") }, { t: "Inicio", v: (x) => <Momento v={x.inicio} /> }, { t: "Duración", v: (x) => (x.pasos.length > 1 ? hace(Math.round((+new Date(x.actualizado) - +new Date(x.inicio)) / 1000)) : "") }, { t: "Código", v: (x) => <span className="mono">{x.id.slice(0, 8)}</span> }]} />
    </Seccion>

    <Seccion titulo="Servicios">
      <Tabla filas={procesos} vacio={<Vacio titulo="Ningún proceso ha informado">Cada proceso envía una señal por minuto.</Vacio>} columnas={[{ t: "Proceso", v: (x) => <span className="fuerte">{PROCESO[x.tipo] ?? x.tipo}</span> }, { t: "Estado", v: (x) => { const vivo = x.segundos <= 180 && !x.detenido; return <Estado v={vivo ? "correcto" : "revision_manual"} texto={vivo ? "En marcha" : x.detenido ? "Detenido" : "Sin señal"} />; } }, { t: "Última señal", v: (x) => `Hace ${hace(x.segundos)}` }, { t: "En marcha desde", v: (x) => <Momento v={x.iniciado} /> }, { t: "Versión", v: (x) => x.version }, { t: "Últimos 5 minutos", v: (x) => { const s = x.detalle.solicitudes; return s?.solicitudes ? `${s.solicitudes} solicitudes, ${s.fallos} con fallo, 95 % bajo ${s.p95Ms} ms` : <span className="tenue">Sin solicitudes medidas</span>; } }]} />
      <dl className="datos"><dt>Base de datos</dt><dd>{si(true)} {p.estado.baseMb} MB</dd><dt>Almacenamiento</dt><dd>{si(p.almacen)}</dd><dt>Trabajos</dt><dd>{cola.en_cola} en cola, {cola.revision_manual} en revisión</dd>
        {m && <><dt>Disco libre</dt><dd>{m.disco ? `${Math.round(m.disco.libreMb / 1024)} de ${Math.round(m.disco.totalMb / 1024)} GB` : "Sin dato"}</dd><dt>Memoria disponible</dt><dd>{(m.memoriaLibreMb / 1024).toFixed(1).replace(".", ",")} de {(m.memoriaTotalMb / 1024).toFixed(1).replace(".", ",")} GB</dd><dt>Carga</dt><dd>{String(m.carga).replace(".", ",")} con {m.nucleos} núcleos</dd></>}</dl>
    </Seccion>

    <section id="rastreo" className="seccion"><header><h2>Rastrear un código</h2></header><p className="menor tenue">El código que ve una persona cuando algo falla, o el que devuelve la API en X-Correlacion.</p>
      <Form action="/soporte" className="filtros" role="search"><label><span className="oculto">Código</span><input type="search" name="codigo" defaultValue={codigo} placeholder="Ej.: 3f9a21bc" minLength={8} /></label><button className="boton">Rastrear</button></Form>
      {r === null && <Vacio titulo="Ese código no es válido">Debe tener al menos 8 caracteres.</Vacio>}
      {r && (r.despliegues.length + r.eventos.length + r.trabajos.length + r.incidentes.length === 0 ? <Vacio titulo="Nada registrado con ese código">Una consulta sin cambios ni fallos solo deja huella en el registro técnico del servidor.</Vacio> : <>
        {r.despliegues.length > 0 && <Tabla filas={r.despliegues.flatMap((d) => d.pasos.map((x, n) => ({ id: `${d.id}-${n}`, version: d.version, ...x })))} vacio={null} columnas={[{ t: "Actualización", v: (x) => <span className="fuerte">{x.version}</span> }, { t: "Paso", v: (x) => <Estado v={x.estado} texto={ESTADOS_DESPLIEGUE[x.estado]} /> }, { t: "Fecha", v: (x) => <Momento v={x.en} /> }]} />}
        {r.eventos.length > 0 && <Tabla filas={r.eventos} vacio={null} columnas={[{ t: "Cambio registrado", v: (x) => <span className="fuerte">{x.accion}</span> }, { t: "Operación", v: (x) => x.operacion ?? "" }, { t: "Actor", v: (x) => x.actor_tipo }, { t: "Fecha", v: (x) => <Momento v={x.momento} /> }]} />}
        {r.trabajos.length > 0 && <Tabla filas={r.trabajos} vacio={null} columnas={[{ t: "Trabajo", v: (x) => <span className="fuerte">{NOMBRE_TRABAJO[x.tipo] ?? x.tipo}</span> }, { t: "Estado", v: (x) => <Estado v={x.estado} /> }, { t: "Intento", num: true, v: (x) => x.numero ?? "" }, { t: "Resultado", v: (x) => x.codigo ?? x.resultado ?? "" }, { t: "Inicio", v: (x) => x.inicio && <Momento v={x.inicio} /> }]} />}
        {r.incidentes.length > 0 && <Tabla filas={r.incidentes} vacio={null} columnas={[{ t: "Incidente", v: (x) => <span className="fuerte">{x.codigo}</span> }, { t: "Operación", v: (x) => x.operacion ?? "" }, { t: "Mensaje técnico", v: (x) => x.mensaje }, { t: "Último", v: (x) => <Momento v={x.ultimo} /> }]} />}</>)}
    </section>

    <Seccion titulo="Incidentes" nota="Los fallos iguales se agrupan en uno.">
      <Tabla filas={p.incidentes} vacio={<Vacio titulo="Sin incidentes registrados" />} columnas={[{ t: "Fallo", v: (x) => <><span className="fuerte">{x.codigo}</span><br /><span className="menor tenue">{CATALOGO[x.codigo as CodigoError]?.significado}</span></> }, { t: "Operación", v: (x) => x.operacion ?? x.superficie }, { t: "Mensaje técnico", v: (x) => <span className="menor">{x.mensaje}</span> }, { t: "Veces", num: true, v: (x) => x.ocurrencias }, { t: "Último", v: (x) => <Momento v={x.ultimo} /> }, { t: "Código", v: (x) => corta(x.correlacion) }, { t: "Acciones", v: (x) => x.resuelto ? <Estado v="correcto" texto="Atendido" /> : <Dialogo boton="Atender" titulo="Atender incidente" clase="boton chico"><Formulario accion={atenderIncidente.bind(null, x.id)} enviar="Marcar como atendido"><Campo nombre="nota" etiqueta="Qué se encontró y qué se hizo" tipo="textarea" /></Formulario></Dialogo> }]} />
    </Seccion>

    <Seccion titulo="Trabajos con problemas" nota={`Uno en revisión se puede devolver a la cola hasta ${REINTENTOS_MANUALES} veces.`}>
      <Tabla filas={p.trabajos} vacio={<Vacio titulo="Ninguno" />} columnas={[{ t: "Trabajo", v: (x) => <span className="fuerte">{NOMBRE_TRABAJO[x.tipo] ?? x.tipo}</span> }, { t: "Estado", v: (x) => <Estado v={x.estado} /> }, { t: "Error", v: (x) => <span className="menor">{x.codigo ? `${x.codigo}: ${x.error}` : ""}</span> }, { t: "Creado", v: (x) => <Momento v={x.creado} /> }, { t: "Código", v: (x) => corta(x.correlacion) }, { t: "Acciones", v: (x) => x.estado === "revision_manual" && x.propio && puede(actor, "soporte.reintentar") && (x.reintentos < REINTENTOS_MANUALES ? <BotonAccion accion={reintentarTrabajo.bind(null, x.id)}>Reintentar</BotonAccion> : <span className="menor">Investigar la causa</span>) }]} />
    </Seccion>

    <Seccion titulo="Consistencia de los datos" nota="Solo se informa. Una diferencia la resuelve el área responsable; reiniciar no la corrige.">
      {conCasos.length ? <Tabla filas={conCasos.map((x) => ({ id: x.clave, ...x }))} vacio={null} columnas={[{ t: "Diferencia", v: (x) => <span className="fuerte">{x.titulo}</span> }, { t: "Casos", num: true, v: (x) => x.casos }, { t: "Área", v: (x) => x.area }, { t: "Identificadores", v: (x) => <span className="mono minimo">{x.ejemplos.join(", ")}</span> }]} /> : <Vacio titulo={`Las ${p.consistencia.length} comprobaciones cuadran`} />}
    </Seccion>

    <Seccion titulo="Respaldos" nota={respaldo.restauracion ? undefined : "Todavía no hay una restauración verificada: hasta entonces, no se sabe si los respaldos sirven."}>
      <Tabla filas={p.respaldos} vacio={<Vacio titulo="Sin respaldos registrados">Los registran los guiones del servidor al terminar.</Vacio>} columnas={[{ t: "Tipo", v: (x) => <span className="fuerte">{x.tipo === "respaldo" ? "Respaldo" : "Prueba de restauración"}</span> }, { t: "Resultado", v: (x) => <Estado v={x.correcto ? "correcto" : "revision_manual"} texto={x.correcto ? "Correcto" : "Falló"} /> }, { t: "Fuera del servidor", v: (x) => x.tipo === "respaldo" ? (x.externo ? "Sí" : "No") : "" }, { t: "Tamaño", num: true, v: (x) => x.bytes ? `${(Number(x.bytes) / 1048576).toFixed(1).replace(".", ",")} MB` : "" }, { t: "Detalle", v: (x) => x.detalle ?? "" }, { t: "Fecha", v: (x) => <Momento v={x.creado} /> }]} />
    </Seccion>

    <Seccion titulo="Historial de alertas">
      <Tabla filas={p.alertas} vacio={<Vacio titulo="Sin alertas registradas" />} columnas={[{ t: "Alerta", v: (x) => <span className="fuerte">{ALERTAS_TECNICAS[x.clave as ClaveAlerta]?.titulo ?? x.clave}</span> }, { t: "Severidad", v: (x) => <span title={SEVERIDADES[x.severidad as keyof typeof SEVERIDADES]}><Estado v={x.severidad} texto={NIVEL[x.severidad]} /></span> }, { t: "Detalle", v: (x) => x.mensaje }, { t: "Abierta", v: (x) => <Momento v={x.abierta} /> }, { t: "Recuperada", v: (x) => x.resuelta ? <Momento v={x.resuelta} /> : <span className="peligro">Vigente</span> }]} />
    </Seccion>

    <Seccion titulo="Procedimientos"><ul className="lista">{Object.entries(PROCEDIMIENTOS).map(([k, t]) => <li key={k}><a href={guia(k)} target="_blank" rel="noreferrer">{t}</a></li>)}</ul></Seccion>
  </>;
}
