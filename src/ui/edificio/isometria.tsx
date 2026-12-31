import type { CSSProperties, ReactNode } from "react";

/** Variables de estilo: los colores se nombran en tokens.css, nunca aquí. */
export const v = (o: Record<`--${string}`, string | number>) => o as CSSProperties;
type P3 = [number, number, number?];
/** Proyección isométrica. U es el tamaño de una unidad; (ox, oy) es donde cae el origen. */
export function isometria(U: number, ox: number, oy: number) {
  const P = (x: number, y: number, z = 0): [number, number] => [ox + (x - y) * 0.866 * U, oy + (x + y) * 0.5 * U - z * U];
  const puntos = (l: P3[]) => l.map((p) => P(...p).map((n) => n.toFixed(1)).join()).join(" ");
  const Caja = ({ x, y, z = 0, w, d, h, c, clase = "" }: { x: number; y: number; z?: number; w: number; d: number; h: number; c: string; clase?: string }) => {
    const X = x + w, Y = y + d, Z = z + h;
    return <g className={`cubo ${clase}`} style={v({ "--c": `var(${c})` })}><polygon className="izq" points={puntos([[x, Y, z], [X, Y, z], [X, Y, Z], [x, Y, Z]])} /><polygon className="der" points={puntos([[X, y, z], [X, Y, z], [X, Y, Z], [X, y, Z]])} /><polygon className="sup" points={puntos([[x, y, Z], [X, y, Z], [X, Y, Z], [x, Y, Z]])} /></g>;
  };
  const Plano = ({ l, clase, c }: { l: P3[]; clase: string; c?: string }) => <polygon className={clase} points={puntos(l)} style={c ? v({ "--c": `var(${c})` }) : undefined} />;
  const Linea = ({ l, clase, c }: { l: [P3, P3]; clase: string; c?: string }) => <polyline className={clase} points={puntos(l)} fill="none" style={c ? v({ "--c": `var(${c})` }) : undefined} />;
  return { P, Caja, Plano, Linea };
}
export const Difuso = ({ id }: { id: string }): ReactNode => <defs><filter id={id}><feGaussianBlur stdDeviation="13" /></filter></defs>;
/** De atrás hacia adelante, para que lo cercano tape a lo lejano. */
export const profundidad = (a: { x: number; y: number }, b: { x: number; y: number }) => a.x + a.y - b.x - b.y;
