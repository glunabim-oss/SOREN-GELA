import type { Moneda } from "@/dominio/dinero";
import { formatearCampo } from "@/dominio/dinero";
import { opcionesClientes } from "@/modulos/comercial";
import { listarPersonas, type Actor } from "@/modulos/nucleo";
import { crearOportunidad } from "@/web/acciones/comercial";
import { opciones, personas } from "./base";
import { Campo, Dialogo, EditorPresupuesto, Formulario, Marca } from "./cliente";

type Cli = { nombre: string; razonSocial: string | null; rut: string | null; giro: string | null; direccion: string | null; estado: string; notas: string | null };
export function CamposCliente({ c }: { c?: Cli }) {
  return <><Campo nombre="nombre" etiqueta="Nombre" valor={c?.nombre} /><div className="par"><Campo nombre="razonSocial" etiqueta="Razón social" valor={c?.razonSocial} /><Campo nombre="rut" etiqueta="RUT" valor={c?.rut} /></div><div className="par"><Campo nombre="giro" etiqueta="Giro" valor={c?.giro} /><Campo nombre="estado" etiqueta="Estado" tipo="select" valor={c?.estado ?? "activo"} opciones={opciones(["activo", "inactivo", "bloqueado"])} /></div><Campo nombre="direccion" etiqueta="Dirección" valor={c?.direccion} /><Campo nombre="notas" etiqueta="Notas" tipo="textarea" valor={c?.notas} /></>;
}
type Op = { nombre: string; tipo: string; esLicitacion: boolean; responsableId: string | null; origen: string | null; alcance: string | null; cierreEstimado: string | null };
export function CamposOportunidad({ o, gente, licitacion }: { o?: Op; licitacion?: boolean; gente: { id: string; nombre: string }[] }) {
  return <><Campo nombre="nombre" etiqueta="Nombre" valor={o?.nombre} /><div className="par"><Campo nombre="tipo" etiqueta="Tipo" tipo="select" valor={o?.tipo ?? "proyecto"} opciones={opciones(["proyecto", "ejecucion", "mantencion"])} /><Campo nombre="responsableId" etiqueta="Responsable" tipo="select" vacio="Sin asignar" valor={o?.responsableId} opciones={personas(gente)} /></div><div className="par"><Campo nombre="cierreEstimado" etiqueta="Cierre estimado" tipo="date" valor={o?.cierreEstimado} /><Campo nombre="origen" etiqueta="Origen" valor={o?.origen} placeholder="Ej.: referido, web, licitación" /></div><Marca nombre="esLicitacion" marcado={o?.esLicitacion ?? licitacion}>Es una licitación</Marca><Campo nombre="alcance" etiqueta="Alcance solicitado" tipo="textarea" valor={o?.alcance} /></>;
}
export async function NuevaOportunidad({ actor, clienteId, licitacion, rio }: { actor: Actor; clienteId?: string; licitacion?: boolean; rio?: boolean }) {
  const [clientes, gente] = await Promise.all([opcionesClientes(actor), listarPersonas(actor)]);
  return <Dialogo boton={licitacion ? "Nueva licitación" : "Nueva oportunidad"} clase="boton principal"><Formulario accion={crearOportunidad} enviar="Crear oportunidad">{rio && <input type="hidden" name="$rio" value="on" />}<Campo nombre="clienteId" etiqueta="Cliente" tipo="select" vacio="Elige un cliente" valor={clienteId} opciones={personas(clientes)} /><CamposOportunidad gente={gente} licitacion={licitacion} /></Formulario></Dialogo>;
}
export function CamposPresupuesto({ p, impuesto }: { p?: { moneda: Moneda; neto: string; impuestoPuntos: string; vigenteHasta: string | null; condiciones: string | null; hitos: { descripcion: string; porcentaje: string; diasPlazo: number | null }[] }; impuesto: string }) {
  return <EditorPresupuesto inicial={p ? { ...p, neto: formatearCampo(p.neto), impuestoPuntos: formatearCampo(p.impuestoPuntos), hitos: p.hitos.map((h) => ({ descripcion: h.descripcion, porcentaje: formatearCampo(h.porcentaje), diasPlazo: h.diasPlazo })) } : { moneda: "CLP", neto: "", impuestoPuntos: formatearCampo(impuesto), vigenteHasta: null, condiciones: null, hitos: [{ descripcion: "Anticipo", porcentaje: "50", diasPlazo: 0 }, { descripcion: "Entrega final", porcentaje: "50", diasPlazo: null }] }} />;
}
