import Link from "next/link";
import { formatearFecha } from "@/dominio/fechas";
import type { FilaTareaGlobal } from "@/modulos/operaciones";
import { v } from "./estilo";

const DIA = 86_400_000, ms = (f: string) => Date.parse(`${f}T00:00:00Z`);
/** Las tareas con fecha, en una línea de tiempo: de cuándo parten a cuándo vencen. */
export function Cronograma({ tareas, hoy }: { tareas: FilaTareaGlobal[]; hoy: string }) {
  const l = tareas.filter((t) => t.vence).slice(0, 24);
  if (l.length < 2) return null;
  const h = ms(hoy), desde = Math.min(h, ...l.map((t) => ms(t.inicio ?? t.vence!))) - 6 * DIA, hasta = Math.max(h + 14 * DIA, ...l.map((t) => ms(t.vence!))) + 5 * DIA, por = (x: number) => ((x - desde) / (hasta - desde)) * 100;
  const meses: number[] = [], d = new Date(desde);
  for (let m = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1); m < hasta; m = Date.UTC(new Date(m).getUTCFullYear(), new Date(m).getUTCMonth() + 1, 1)) meses.push(m);
  // Con muchos meses, se rotula uno de cada tantos: los nombres no se pisan.
  const salto = Math.ceil(meses.length / 6), nombre = new Intl.DateTimeFormat("es-CL", { month: "short", timeZone: "UTC" });
  return <div className="cronograma"><div style={v({ "--n": l.length })}>
    {meses.filter((_, i) => i % salto === 0).map((m) => <span key={m} className="mes" style={v({ "--x": `${por(m).toFixed(2)}%` })}>{nombre.format(m)}</span>)}
    <span className="hoy-marca" style={v({ "--x": `${por(h).toFixed(2)}%` })}><span>hoy</span></span>
    {l.map((t, i) => { const a = ms(t.inicio && t.inicio < t.vence! ? t.inicio : t.vence!); return <Link key={t.id} href={`/direccion/tareas?elemento=${t.id}`} scroll={false} data-vencida={t.vence! < hoy} title={`${t.titulo}, vence ${formatearFecha(t.vence)}`} aria-label={`${t.titulo}, vence ${formatearFecha(t.vence)}`} style={v({ "--fila": i, "--x": `${por(a).toFixed(2)}%`, "--l": `${(por(ms(t.vence!)) - por(a)).toFixed(2)}%` })} />; })}
  </div></div>;
}
