import { readFileSync } from "node:fs";
import { hostname } from "node:os";
import paquete from "../../package.json";

/** Escrito dentro de la imagen al construirla: la web, el worker y los comandos leen el mismo. En desarrollo no existe. */
const identidad = ((): { version?: string; revision?: string; construida?: string } => {
  try { return process.env.SOREN_IDENTIDAD ? JSON.parse(readFileSync(/* turbopackIgnore: true */ process.env.SOREN_IDENTIDAD, "utf8")) : {}; } catch { return {}; }
})();
/** Qué se está ejecutando. El número sale solo de package.json. */
export const instalacion = {
  version: identidad.version ?? paquete.version,
  revision: identidad.revision ?? "sin-identificar",
  ambiente: process.env.AMBIENTE || (process.env.NODE_ENV === "test" ? "pruebas" : "desarrollo"),
};
/** Cuándo se construyó y qué imagen exacta se instaló. Solo se muestran en diagnóstico. */
export const artefacto = { construida: identidad.construida ?? null, digest: process.env.SOREN_IMAGEN?.split("@")[1] ?? null };
export const esProduccion = () => instalacion.ambiente === "produccion";
/** Identifica al proceso, no a la máquina: el nombre del contenedor es aleatorio. */
export const idProceso = (tipo: string) => `${tipo}:${hostname()}:${process.pid}`;
