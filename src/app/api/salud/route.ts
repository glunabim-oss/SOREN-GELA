import { sql } from "drizzle-orm";
import { bd } from "@/datos/conexion";
import { almacen } from "@/integraciones/almacen";

export const dynamic = "force-dynamic";
/** Informa solo si cada dependencia responde; los detalles quedan en el registro del servidor. */
export async function GET() {
  const probar = async (nombre: string, f: () => Promise<unknown>) => { try { await f(); return true; } catch (e) { console.error(`[salud] ${nombre}:`, e instanceof Error ? e.message : e); return false; } };
  const [base, archivos] = await Promise.all([probar("base", () => bd().execute(sql`select 1`)), probar("almacén", async () => (await almacen()).comprobar())]);
  return Response.json({ estado: base && archivos ? "operativo" : "degradado", base, archivos }, { status: base && archivos ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
