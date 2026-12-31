import { resumenProyecto } from "@/modulos/finanzas";
import { api } from "@/web/api";
export const GET = api(({ actor, params }) => resumenProyecto(actor, params.id!));
