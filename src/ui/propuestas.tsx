import Link from "next/link";
import { etiqueta } from "@/dominio/estados";
import { formatearFecha } from "@/dominio/fechas";
import { TIPOS_PROPUESTA, type listarPropuestas } from "@/modulos/direccion";
import { resolver } from "@/web/acciones/direccion";
import { Estado, Momento, Vacio } from "./base";
import { Campo, Dialogo, Formulario } from "./cliente";
type P = Awaited<ReturnType<typeof listarPropuestas>>["filas"][number];
const NOMBRES: Record<string, string> = { titulo: "Título", estado: "Nuevo estado", fechaPrevista: "Nueva fecha prevista", motivo: "Motivo", vence: "Vence", inicio: "Inicio", prioridad: "Prioridad", detalle: "Detalle" };
export function ListaPropuestas({ filas, resuelve }: { filas: P[]; resuelve: boolean }) {
  if (!filas.length) return <Vacio titulo="Sin propuestas">Cuando LIV u otra persona proponga un cambio, aparecerá aquí con su justificación antes de aplicarse.</Vacio>;
  return <ul className="pila">{filas.map((p) => { const nombre = TIPOS_PROPUESTA[p.tipo]?.nombre ?? p.tipo; return <li key={p.id} className="panel pila"><header className="encabezado"><div><h2>{nombre}{p.sujeto && <span className="tenue">: {p.sujeto}</span>}</h2><span className="menor tenue">{p.actor_nombre}{p.actor_tipo === "servicio" && " (servicio)"} · <Momento v={p.creado_en} />{p.codigo && <> · <Link href={`/proyectos/${p.proyecto_id}`}>{p.codigo}</Link></>}</span></div><Estado v={p.estado} /></header>
    <p className="pre">{p.justificacion}</p><dl className="datos">{Object.entries(p.datos).filter(([k]) => k in NOMBRES).map(([k, v]) => <div key={k} style={{ display: "contents" }}><dt>{NOMBRES[k]}</dt><dd>{typeof v === "string" ? (/^\d{4}-\d\d-\d\d$/.test(v) ? formatearFecha(v) : etiqueta(v)) : JSON.stringify(v)}</dd></div>)}</dl>
    {Object.keys(p.datos).some((k) => !(k in NOMBRES) && !/Id$/.test(k)) && <details className="minimo"><summary>Ver todos los datos</summary><pre style={{ whiteSpace: "pre-wrap" }}>{JSON.stringify(p.datos, null, 2)}</pre></details>}
    {p.estado === "pendiente" ? resuelve && <div className="acciones">{[true, false].map((si) => <Dialogo key={String(si)} boton={si ? "Aprobar y aplicar" : "Rechazar"} clase={`boton ${si ? "principal" : ""}`} titulo={si ? "Aprobar propuesta" : "Rechazar propuesta"}><Formulario accion={resolver.bind(null, p.id, si)} enviar={si ? "Aprobar y aplicar" : "Rechazar"} riesgo={!si}><p className="tenue">{si ? "El cambio se aplicará ahora y quedará registrado a tu nombre." : "No se modificará nada. La propuesta quedará en el historial."}</p><Campo nombre="resolucion" etiqueta="Comentario" tipo="textarea" /></Formulario></Dialogo>)}</div> : <p className="menor tenue">Resuelta por {p.resuelta}, <Momento v={p.resuelta_en!} />{p.resolucion && `. ${p.resolucion}`}</p>}</li>; })}</ul>;
}
