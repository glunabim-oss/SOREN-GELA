import { ErrorValidacion } from "@/dominio/errores";
import { cambiarEstadoTarea } from "@/modulos/operaciones";
import { api } from "@/web/api";
/** Cambia el estado. Las demás modificaciones se hacen por propuesta (tarea.actualizar). */
export const PATCH = api(async ({ actor, params, cuerpo }) => {
  if (typeof cuerpo.estado !== "string") throw new ErrorValidacion({ estado: "Indica el estado." });
  await cambiarEstadoTarea(actor, params.id!, cuerpo.estado);
  return { id: params.id, estado: cuerpo.estado };
});
