import { listarOportunidades } from "@/modulos/comercial";
import { api, pagina } from "@/web/api";
export const GET = api(async ({ actor, query }) => pagina(await listarOportunidades(actor, { q: query.get("q") ?? undefined, estado: query.get("estado") ?? undefined, pagina: Number(query.get("pagina")) })));
