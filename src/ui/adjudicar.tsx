import { hoy } from "@/dominio/fechas";
import { opciones, personas } from "./base";
import { Campo } from "./cliente";

export interface DatosAdjudicar { cuotas: number; total: string; nombre: string; tipo: string; responsableId: string | null; gente: { id: string; nombre: string }[]; plantillas: { v: string; t: string }[] }
/** Lo que se decide al adjudicar. Es el mismo formulario en el detalle de la oportunidad y en el río. */
export function CamposAdjudicar({ d }: { d: DatosAdjudicar }) {
  return <><p className="tenue">Se creará el proyecto con {d.cuotas === 1 ? "1 cuota prevista" : `${d.cuotas} cuotas previstas`} por {d.total}. Todavía no es dinero cobrado.</p><Campo nombre="nombre" etiqueta="Nombre del proyecto" valor={d.nombre} /><div className="par"><Campo nombre="tipo" etiqueta="Tipo" tipo="select" valor={d.tipo} opciones={opciones(["proyecto", "ejecucion", "mantencion"])} /><Campo nombre="codigo" etiqueta="Código" placeholder="Automático" ayuda="En blanco se asigna el siguiente libre." /></div><div className="par"><Campo nombre="inicio" etiqueta="Inicio" tipo="date" valor={hoy()} /><Campo nombre="responsableId" etiqueta="Responsable" tipo="select" vacio="Sin asignar" valor={d.responsableId} opciones={personas(d.gente)} /></div><Campo nombre="plantillaVersionId" etiqueta="Plantilla de trabajo" tipo="select" vacio="Sin plantilla" valor={d.plantillas[0]?.v} ayuda="Define las fases: son los pisos del proyecto en Operaciones. También se puede aplicar después." opciones={d.plantillas} /></>;
}
