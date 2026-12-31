import { obtenerPropuesta } from "@/modulos/direccion";
import { api } from "@/web/api";
export const GET = api(({ actor, params }) => obtenerPropuesta(actor, params.id!));
