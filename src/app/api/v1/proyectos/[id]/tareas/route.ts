import { crearTarea, planDe } from "@/modulos/operaciones";
import { api } from "@/web/api";
export const GET = api(async ({ actor, params }) => { const { fases, tareas } = await planDe(actor, params.id!); return { fases, datos: tareas }; });
export const POST = api(({ actor, params, cuerpo }) => crearTarea(actor, { ...cuerpo, proyectoId: params.id }), 201);
