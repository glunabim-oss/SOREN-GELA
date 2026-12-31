import { cpus, freemem, loadavg, totalmem } from "node:os";
import { statfsSync } from "node:fs";

/**
 * Métricas en memoria de cada proceso. Se publican en formato Prometheus y viajan resumidas en el latido.
 * Las etiquetas son conjuntos cerrados (operación, resultado): nunca identificadores ni direcciones con valores.
 */
const LIMITES = [25, 50, 100, 250, 500, 1000, 2500, 5000, 10000];
interface Serie { etiquetas: Record<string, string>; cuenta: number; suma: number; cubos: number[] }
interface Estado { series: Map<string, Serie>; recientes: { t: number; ms: number; fallo: boolean }[]; inicio: number }
const global_ = globalThis as unknown as { __sorenMetricas?: Estado };
const estado: Estado = (global_.__sorenMetricas ??= { series: new Map(), recientes: [], inicio: Date.now() });

export function medir(nombre: string, etiquetas: Record<string, string>, ms: number) {
  const clave = `${nombre}${JSON.stringify(etiquetas)}`;
  let s = estado.series.get(clave);
  if (!s) estado.series.set(clave, (s = { etiquetas: { __nombre: nombre, ...etiquetas }, cuenta: 0, suma: 0, cubos: LIMITES.map(() => 0) }));
  s.cuenta++; s.suma += ms;
  LIMITES.forEach((l, i) => { if (ms <= l) s.cubos[i]!++; });
}
/** Una solicitud terminada: alimenta la tasa de fallos y la latencia de los últimos cinco minutos. */
export function medirSolicitud(superficie: string, resultado: "correcto" | "rechazado" | "fallo", ms: number) {
  medir("soren_solicitud_ms", { superficie, resultado }, ms);
  estado.recientes.push({ t: Date.now(), ms, fallo: resultado === "fallo" });
  if (estado.recientes.length > 5000) estado.recientes.splice(0, 1000);
}
export function resumenReciente(minutos = 5) {
  const desde = Date.now() - minutos * 60_000, r = estado.recientes.filter((x) => x.t >= desde), ms = r.map((x) => x.ms).sort((a, b) => a - b);
  return { solicitudes: r.length, fallos: r.filter((x) => x.fallo).length, p95Ms: ms.length ? Math.round(ms[Math.min(ms.length - 1, Math.floor(ms.length * 0.95))]!) : null };
}
/** Recursos de la máquina vistos desde el proceso. En un contenedor, disco y memoria son los del servidor. */
export function recursos() {
  let disco: { totalMb: number; libreMb: number } | null = null;
  try { const f = statfsSync("/"); disco = { totalMb: Math.round((f.blocks * f.bsize) / 1048576), libreMb: Math.round((f.bavail * f.bsize) / 1048576) }; } catch { /* sin dato: se informa como desconocido */ }
  return { memoriaProcesoMb: Math.round(process.memoryUsage().rss / 1048576), memoriaTotalMb: Math.round(totalmem() / 1048576), memoriaLibreMb: Math.round(freemem() / 1048576), carga: Number(loadavg()[0]!.toFixed(2)), nucleos: cpus().length, disco };
}

const escapar = (v: string) => v.replace(/[\\"\n]/g, "_");
export function textoPrometheus(medidores: { nombre: string; ayuda: string; valores: { etiquetas?: Record<string, string>; valor: number }[] }[] = []) {
  const etiquetas = (e: Record<string, string>) => { const p = Object.entries(e).filter(([k]) => k !== "__nombre").map(([k, v]) => `${k}="${escapar(v)}"`); return p.length ? `{${p.join(",")}}` : ""; };
  const lineas: string[] = [];
  const porNombre = Map.groupBy(estado.series.values(), (s) => s.etiquetas.__nombre!);
  for (const [n, series] of porNombre) {
    lineas.push(`# TYPE ${n} histogram`);
    for (const s of series) {
      LIMITES.forEach((l, i) => lineas.push(`${n}_bucket${etiquetas({ ...s.etiquetas, le: String(l) })} ${s.cubos[i]}`));
      lineas.push(`${n}_bucket${etiquetas({ ...s.etiquetas, le: "+Inf" })} ${s.cuenta}`, `${n}_sum${etiquetas(s.etiquetas)} ${Math.round(s.suma)}`, `${n}_count${etiquetas(s.etiquetas)} ${s.cuenta}`);
    }
  }
  for (const m of medidores) { lineas.push(`# HELP ${m.nombre} ${m.ayuda}`, `# TYPE ${m.nombre} gauge`); for (const v of m.valores) lineas.push(`${m.nombre}${etiquetas(v.etiquetas ?? {})} ${v.valor}`); }
  return `${lineas.join("\n")}\n`;
}
