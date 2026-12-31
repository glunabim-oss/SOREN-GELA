import { hostname } from "node:os";
/** Qué se está ejecutando. La imagen lo fija al construirse; en desarrollo queda declarado como tal. */
export const instalacion = {
  version: process.env.SOREN_VERSION || "desarrollo",
  revision: process.env.SOREN_REVISION || "sin-identificar",
  ambiente: process.env.AMBIENTE || (process.env.NODE_ENV === "test" ? "pruebas" : "desarrollo"),
};
export const esProduccion = () => instalacion.ambiente === "produccion";
/** Identifica al proceso, no a la máquina: el nombre del contenedor es aleatorio. */
export const idProceso = (tipo: string) => `${tipo}:${hostname()}:${process.pid}`;
