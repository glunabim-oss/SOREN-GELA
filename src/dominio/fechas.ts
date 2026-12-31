export const ZONA = "America/Santiago";
/** Fecha local de la empresa como AAAA-MM-DD. */
export const hoy = (d = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: ZONA }).format(new Date(d));
export function sumarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}
export function formatearFecha(f: string | null | undefined): string {
  if (!f) return "Sin fecha";
  return new Intl.DateTimeFormat("es-CL", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${f.slice(0, 10)}T00:00:00Z`));
}
export const formatearMomento = (d: Date | string) =>
  new Intl.DateTimeFormat("es-CL", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: ZONA }).format(new Date(d));
