/** Columnas que cada organización agrega a sus tableros. Guardan datos propios de la empresa; nunca alimentan cálculos de SOREN. */
export const REGISTROS_COLUMNA = ["cliente", "oportunidad", "proyecto", "tarea", "entregable", "cuota", "gasto"] as const;
export type RegistroColumna = (typeof REGISTROS_COLUMNA)[number];
export const TIPOS_COLUMNA = { texto: "Texto", numero: "Número", fecha: "Fecha", estado: "Etiquetas de color", persona: "Persona", si: "Sí o no", enlace: "Enlace web" } as const;
export type TipoColumna = keyof typeof TIPOS_COLUMNA;
export const LISTA_TIPOS = Object.keys(TIPOS_COLUMNA) as [TipoColumna, ...TipoColumna[]];
export const COLORES_ETIQUETA = ["azul", "verde", "naranja", "rojo", "morado", "turquesa", "rosa", "marino", "pizarra", "gris"] as const;
export type ColorEtiqueta = (typeof COLORES_ETIQUETA)[number];
export const MAX_COLUMNAS = 20, MAX_ETIQUETAS = 30;

const simple = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
export const mismoNombre = (a: string, b: string) => simple(a) === simple(b);
/** Un número escrito a mano no puede pasar por dinero cobrado o pagado: eso sale solo de los registros reales. */
export const pareceDineroReal = (titulo: string) => /\b(cobrad|pagad|recibid|liquidad|reembolsad)[oa]s?\b/.test(simple(titulo));

/** Solo direcciones web. Completa "https://" si falta. Devuelve null si no lo es. */
export function leerEnlace(texto: string): string | null {
  const t = texto.trim();
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) && !/^[^/:]+:\d/.test(t) ? t : `https://${t}`);
    return (u.protocol === "https:" || u.protocol === "http:") && !u.username && !u.password && u.hostname.includes(".") ? u.href : null;
  } catch { return null; }
}
