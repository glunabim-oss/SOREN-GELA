import { especificacion } from "@/contratos/api";
/** La especificación es la misma que está en docs/openapi.json. No contiene datos. */
export const dynamic = "force-static";
export const GET = () => Response.json(especificacion());
