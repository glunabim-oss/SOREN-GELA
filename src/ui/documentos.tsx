import Link from "next/link";
import { CATEGORIAS, type Ambito, type FilaDocumento } from "@/modulos/documentos";
import { puede, type Actor } from "@/modulos/nucleo";
import { archivarDocumento, subirDocumento, subirVersion } from "@/web/acciones/operaciones";
import { etiqueta } from "@/dominio/estados";
import { Momento, opciones, Tabla, Vacio } from "./base";
import { BotonAccion, Campo, Dialogo, Formulario } from "./cliente";

export const tamano = (b: string | number) => { const n = Number(b); return n < 1024 ? `${n} B` : n < 1_048_576 ? `${Math.round(n / 1024)} KB` : `${(n / 1_048_576).toFixed(1).replace(".", ",")} MB`; };
const edita = (a: Actor, ambito: string) => puede(a, ambito === "finanzas" ? "finanzas.editar" : ambito === "comercial" ? "comercial.editar" : "documentos.editar");
export function SubirDocumento({ destino, boton = "Agregar documento" }: { destino: { proyectoId?: string; oportunidadId?: string; ambito: Ambito }; boton?: string }) {
  return <Dialogo boton={boton}><Formulario accion={subirDocumento.bind(null, destino)} enviar="Agregar"><Campo nombre="titulo" etiqueta="Título" /><Campo nombre="categoria" etiqueta="Categoría" tipo="select" opciones={opciones(CATEGORIAS)} valor={destino.ambito === "finanzas" ? "respaldo" : "documento"} /><Campo nombre="archivo" etiqueta="Archivo" tipo="file" ayuda={`Hasta ${process.env.SUBIDA_MAXIMA_MB ?? 50} MB.`} /><Campo nombre="enlace" etiqueta="O un enlace" tipo="url" placeholder="https://" ayuda="Para modelos pesados o carpetas compartidas." /></Formulario></Dialogo>;
}
export function ListaDocumentos({ actor, filas, conOrigen }: { actor: Actor; filas: FilaDocumento[]; conOrigen?: boolean }) {
  return <Tabla filas={filas} vacio={<Vacio titulo="Sin documentos">Los archivos y enlaces que se agreguen aparecerán aquí con su versión y autor.</Vacio>} columnas={[
    { t: "Documento", v: (d) => <>{d.enlace ? <a className="titulo" href={d.enlace} target="_blank" rel="noreferrer">{d.titulo}</a> : <a className="titulo" href={`/api/documentos/${d.version_id}`}>{d.titulo}</a>}<div className="minimo">{d.enlace ? "Enlace externo" : `${d.nombre_archivo} · ${tamano(d.bytes ?? 0)}`}</div></> },
    ...(conOrigen ? [{ t: "Pertenece a", v: (d: FilaDocumento) => d.proyecto_id ? <Link href={`/proyectos/${d.proyecto_id}`}>{d.codigo}</Link> : <Link href={`/comercial/oportunidades?elemento=${d.oportunidad_id}`}>{d.oportunidad}</Link> }] : []),
    { t: "Categoría", v: (d) => <>{etiqueta(d.categoria)}{d.ambito === "finanzas" && <div className="minimo">Solo Finanzas</div>}</> }, { t: "Versión", v: (d) => (d.version ? `v${d.version}` : "") }, { t: "Actualizado", v: (d) => <><Momento v={d.fecha} /><div className="minimo">{d.autor}</div></> },
    { t: "Acciones", v: (d) => edita(actor, d.ambito) && <div className="acciones">{!d.enlace && <Dialogo boton="Nueva versión" clase="boton chico" titulo={`Nueva versión de ${d.titulo}`}><Formulario accion={subirVersion.bind(null, d.id)} enviar="Subir versión"><Campo nombre="archivo" etiqueta="Archivo" tipo="file" /></Formulario></Dialogo>}<BotonAccion accion={archivarDocumento.bind(null, d.id)} clase="boton chico texto">Archivar</BotonAccion></div> }]} />;
}
