import { instalacion } from "@/observabilidad/version";
import { sesionActual } from "@/web/sesion";

/** La página abierta pregunta aquí si quedó atrás. Exige sesión: la versión instalada no es pública. */
export async function GET() {
  const s = await sesionActual();
  return s ? Response.json({ version: instalacion.version, revision: instalacion.revision }, { headers: { "Cache-Control": "no-store" } }) : new Response(null, { status: 401 });
}
