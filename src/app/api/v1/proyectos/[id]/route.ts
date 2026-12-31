import { fichaProyecto } from "@/modulos/operaciones";
import { api } from "@/web/api";
export const GET = api(async ({ actor, params }) => {
  const p = await fichaProyecto(actor, params.id!);
  return { id: p.id, codigo: p.codigo, nombre: p.nombre, tipo: p.tipo, cliente: { id: p.clienteId, nombre: p.clienteNombre }, estado: p.estado, fase: p.fase, prioridad: p.prioridad, responsable: p.responsable, alcance: p.alcance, inicio: p.inicio, terminoPrevisto: p.terminoPrevisto, avance: { tareas: p.tareas, completadas: p.completadas, atrasadas: p.atrasadas }, plantilla: p.plantilla, actualizadoEn: p.actualizadoEn };
});
