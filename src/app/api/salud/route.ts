import { almacenResponde, baseResponde } from "@/modulos/soporte";
export const dynamic = "force-dynamic";
/** Para el monitoreo externo. Público, así que responde solo si SOREN está completo o no. */
export async function GET() {
  const bien = (await Promise.all([baseResponde(), almacenResponde()])).every(Boolean);
  return Response.json({ estado: bien ? "operativo" : "degradado" }, { status: bien ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
