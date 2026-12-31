import { baseResponde } from "@/modulos/soporte";
export const dynamic = "force-dynamic";
/** Puede atender. Exige la base; sin almacenamiento sigue atendiendo todo lo que no sean archivos. */
export async function GET() {
  const listo = await baseResponde();
  return Response.json({ estado: listo ? "listo" : "no_listo" }, { status: listo ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
