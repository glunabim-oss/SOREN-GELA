import "server-only";
import type { Fallo } from "@/modulos/incidentes";
import { enContexto, esCorrelacion, type Superficie } from "@/observabilidad/contexto";
import { medirSolicitud } from "@/observabilidad/metricas";

/** Cabecera interna que pone src/proxy.ts. Lo que envíe el navegador con ese nombre se reemplaza allí. */
export const CABECERA_CORRELACION = "x-soren-correlacion";
/** Abre el contexto de una solicitud: todo lo que ocurra dentro queda unido por la misma correlación. */
export function enSolicitud<T>(superficie: Superficie, cabeceras: { get(n: string): string | null }, fn: () => Promise<{ valor: T; fallo?: Fallo }>, solicitud?: string): Promise<T> {
  const recibida = cabeceras.get(CABECERA_CORRELACION);
  return enContexto({ superficie, solicitud, ...(esCorrelacion(recibida) && { correlacion: recibida }) }, async () => {
    const inicio = performance.now(), { valor, fallo } = await fn();
    medirSolicitud(superficie, fallo ? (fallo.tecnico ? "fallo" : "rechazado") : "correcto", performance.now() - inicio);
    return valor;
  });
}
