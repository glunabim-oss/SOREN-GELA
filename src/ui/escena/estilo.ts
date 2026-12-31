import type { CSSProperties } from "react";
/** Variables CSS en línea: la posición o el tamaño de un dibujo sale de los datos. */
export const v = (x: Record<`--${string}`, string | number>) => x as CSSProperties;
