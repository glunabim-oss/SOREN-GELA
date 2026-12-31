import type { Instrumentation } from "next";

/** Latido de la web, una vez por minuto. En desarrollo el proceso puede atender ambas superficies. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build") return;
  const { latir } = await import("@/modulos/incidentes"), { almacenResponde } = await import("@/modulos/soporte"), { describirError, registrar } = await import("@/observabilidad/registro");
  const tipo = process.env.SUPERFICIE === "portal" ? "portal" : "gestion";
  registrar("info", "web.inicio", { proceso: tipo });
  const señal = async (detenido = false) => { try { await latir(tipo, { almacen: await almacenResponde() }, detenido); } catch (e) { registrar("aviso", "latido.fallido", { error: describirError(e) }); } };
  void señal();
  setInterval(() => void señal(), 60_000).unref();
}

/** Errores que Next atrapa al dibujar una página: la persona ve un código y soporte puede buscarlo. */
export const onRequestError: Instrumentation.onRequestError = async (e, req, ctx) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { informarFallo } = await import("@/modulos/incidentes"), { enContexto, esCorrelacion } = await import("@/observabilidad/contexto");
  const recibida = req.headers["x-soren-correlacion"], codigo = (e as { digest?: string }).digest;
  await enContexto({ superficie: ctx.routePath.startsWith("/portal") ? "portal" : "gestion", ...(esCorrelacion(recibida) && { correlacion: recibida }) }, () => informarFallo(e, { operacion: `pagina:${ctx.routePath}`, codigoPantalla: codigo }));
};
