import { v } from "./estilo";
/** Barra de dos tramos: lo hecho y lo que falta. Solo dibuja; las cifras van siempre escritas al lado. */
export const Barras = ({ a, b }: { a: number; b: number }) => <div className="barras" aria-hidden="true" style={v({ "--a": `${(a * 100).toFixed(1)}%`, "--b": `${(b * 100).toFixed(1)}%` })}>{a > 0 && <i />}{b > 0 && <u />}</div>;
