import { timingSafeEqual } from "node:crypto";
import { sha256 } from "@/base/huella";
import { detalleParaMonitor, metricasPrometheus } from "@/modulos/soporte";
import { servirTexto } from "@/web/api";
export const dynamic = "force-dynamic";
/** Estado completo y métricas para el monitor. Sin SOPORTE_TOKEN definido, la dirección no existe. */
export async function GET(req: Request) {
  const token = process.env.SOPORTE_TOKEN, recibido = req.headers.get("authorization")?.replace(/^Bearer /i, "") ?? "";
  if (!token || token.length < 32 || !timingSafeEqual(Buffer.from(sha256(recibido)), Buffer.from(sha256(token)))) return new Response("No encontrado", { status: 404 });
  return new URL(req.url).searchParams.get("formato") === "prometheus"
    ? servirTexto(req, "text/plain; version=0.0.4", metricasPrometheus)
    : servirTexto(req, "application/json", async () => JSON.stringify(await detalleParaMonitor()));
}
