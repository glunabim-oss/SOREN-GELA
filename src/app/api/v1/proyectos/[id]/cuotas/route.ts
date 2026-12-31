import { listarCuotas } from "@/modulos/finanzas";
import { exigirProyecto } from "@/modulos/nucleo";
import { api, pagina } from "@/web/api";
export const GET = api(async ({ actor, params }) => { await exigirProyecto(actor, params.id!); return pagina(await listarCuotas(actor, { proyectoId: params.id!, porPagina: 100 })); });
