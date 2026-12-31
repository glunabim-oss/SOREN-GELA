import { aTexto, importe, porcentajeDe, repartir, type Moneda } from "./dinero";

export interface HitoPago { numero: number; descripcion: string; porcentaje: string }
export interface CuotaCalculada extends HitoPago { neto: string; impuesto: string; total: string }

export function calcularPresupuesto(neto: string, impuestoPuntos: string, moneda: Moneda) {
  const n = importe(neto, moneda);
  const i = porcentajeDe(n, impuestoPuntos, moneda);
  return { neto: aTexto(n), impuesto: aTexto(i), total: aTexto(n + i) };
}

/** Neto e impuesto se reparten por separado: ambos cuadran con el presupuesto sin diferencias. */
export function planificarCuotas(p: { neto: string; impuesto: string; moneda: Moneda }, hitos: HitoPago[]): CuotaCalculada[] {
  const puntos = hitos.map((h) => h.porcentaje);
  const netos = repartir(importe(p.neto, p.moneda), puntos, p.moneda);
  const impuestos = repartir(importe(p.impuesto, p.moneda), puntos, p.moneda);
  return hitos.map((h, i) => ({ ...h, neto: aTexto(netos[i]!), impuesto: aTexto(impuestos[i]!), total: aTexto(netos[i]! + impuestos[i]!) }));
}

export type EstadoCuota = "prevista" | "parcial" | "cobrada" | "vencida" | "anulada";

/** El estado de cobro se deriva SIEMPRE de los cobros aplicados; no se guarda ni se marca a mano. */
export function estadoCuota(c: { total: bigint; cobrado: bigint; vence: string | null; anulada: boolean }, hoy: string): EstadoCuota {
  if (c.anulada) return "anulada";
  if (c.cobrado >= c.total) return "cobrada";
  if (c.vence && c.vence < hoy) return "vencida";
  return c.cobrado > 0n ? "parcial" : "prevista";
}
