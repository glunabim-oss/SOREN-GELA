import { crearPropuesta } from "@/modulos/direccion";
import { api } from "@/web/api";
export const POST = api(({ actor, cuerpo }) => crearPropuesta(actor, cuerpo), 201);
