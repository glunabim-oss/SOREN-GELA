/**
 * Dinero y porcentajes.
 *
 * - Todo importe se calcula como entero (bigint) en diezmilésimas de la moneda. Nunca `number`.
 * - En la base se guarda como numeric(18,4) y viaja como texto canónico ("1234.5").
 * - Un porcentaje se guarda en PUNTOS: "19" significa 19 %. La división por 100 ocurre solo aquí.
 * - Redondeo: mitad hacia arriba en valor absoluto, una sola vez y a los decimales de la moneda.
 */
import { ErrorNegocio } from "./errores";

export const MONEDAS = ["CLP", "UF", "USD"] as const;
export type Moneda = (typeof MONEDAS)[number];
export const DECIMALES: Record<Moneda, number> = { CLP: 0, UF: 4, USD: 2 };

const ESCALA = 4;
const FACTOR = 10_000n;
const CIEN_PORCIENTO = 100n * FACTOR;

/** Interpreta texto canónico (punto decimal, sin miles). */
export function aUnidades(texto: string): bigint {
  const m = /^(-?)(\d{1,14})(?:\.(\d{1,4}))?$/.exec(texto.trim());
  if (!m) throw new ErrorNegocio(`"${texto}" no es un número válido.`, "numero_invalido", 400);
  const valor = BigInt(m[2]!) * FACTOR + BigInt((m[3] ?? "").padEnd(ESCALA, "0"));
  return m[1] ? -valor : valor;
}

export function aTexto(unidades: bigint): string {
  const signo = unidades < 0n ? "-" : "";
  const abs = unidades < 0n ? -unidades : unidades;
  const decimales = (abs % FACTOR).toString().padStart(ESCALA, "0").replace(/0+$/, "");
  return `${signo}${abs / FACTOR}${decimales ? `.${decimales}` : ""}`;
}

/** Interpreta lo que escribe una persona en formato chileno: "1.250.000", "38,5", "UF 120,25". */
export function leerNumeroLocal(texto: string): string {
  const limpio = texto.replace(/[$%\s]|UF|USD|CLP/gi, "");
  let canonico = limpio;
  if (limpio.includes(",")) canonico = limpio.replaceAll(".", "").replace(",", ".");
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(limpio)) canonico = limpio.replaceAll(".", "");
  return aTexto(aUnidades(canonico));
}

function dividirRedondeando(n: bigint, d: bigint): bigint {
  const negativo = n < 0n !== d < 0n;
  const [a, b] = [n < 0n ? -n : n, d < 0n ? -d : d];
  const q = (2n * a + b) / (2n * b);
  return negativo ? -q : q;
}

const paso = (moneda: Moneda) => 10n ** BigInt(ESCALA - DECIMALES[moneda]);

export function redondear(unidades: bigint, moneda: Moneda): bigint {
  return dividirRedondeando(unidades, paso(moneda)) * paso(moneda);
}

/** Rechaza importes con más decimales que los de su moneda (p. ej. centavos en CLP). */
export function importe(texto: string, moneda: Moneda): bigint {
  const u = aUnidades(texto);
  if (u % paso(moneda) !== 0n) throw new ErrorNegocio(`Un importe en ${moneda} admite ${DECIMALES[moneda]} decimales.`, "decimales_invalidos", 400);
  return u;
}

/** importe × puntos / 100, redondeado a la moneda. */
export function porcentajeDe(unidades: bigint, puntos: string, moneda: Moneda): bigint {
  return dividirRedondeando(unidades * aUnidades(puntos), CIEN_PORCIENTO * paso(moneda)) * paso(moneda);
}

/** importe × numerador / denominador, redondeado a la moneda. */
export function proporcion(unidades: bigint, numerador: bigint, denominador: bigint, moneda: Moneda): bigint {
  if (denominador === 0n) return 0n;
  return dividirRedondeando(unidades * numerador, denominador * paso(moneda)) * paso(moneda);
}

export function sumaPorcentajes(puntos: string[]): bigint {
  return puntos.reduce((s, p) => s + aUnidades(p), 0n);
}
export const sumaCien = (puntos: string[]) => sumaPorcentajes(puntos) === CIEN_PORCIENTO;

/**
 * Reparte un total según porcentajes que suman 100. La suma de las partes es SIEMPRE el total:
 * las unidades sobrantes van a los mayores restos (en empate, a la primera parte).
 */
export function repartir(total: bigint, puntos: string[], moneda: Moneda): bigint[] {
  if (!sumaCien(puntos)) throw new ErrorNegocio("Los porcentajes deben sumar exactamente 100 %.", "porcentajes_incompletos");
  if (total < 0n) throw new ErrorNegocio("No se puede repartir un importe negativo.");
  const p = paso(moneda);
  const brutos = puntos.map((x, i) => {
    const producto = total * aUnidades(x);
    const divisor = CIEN_PORCIENTO * p;
    return { i, partes: producto / divisor, resto: producto % divisor };
  });
  let sobrante = total / p - brutos.reduce((s, b) => s + b.partes, 0n);
  for (const b of [...brutos].sort((a, c) => (a.resto === c.resto ? a.i - c.i : a.resto > c.resto ? -1 : 1))) {
    if (sobrante <= 0n) break;
    b.partes += 1n;
    sobrante -= 1n;
  }
  return brutos.map((b) => b.partes * p);
}

/** UF → CLP con el valor de la UF de una fecha. */
export function ufAClp(uf: bigint, valorUf: string): bigint {
  return dividirRedondeando(uf * aUnidades(valorUf), FACTOR * FACTOR) * FACTOR;
}
export function clpAUf(clp: bigint, valorUf: string): bigint {
  const v = aUnidades(valorUf);
  if (v <= 0n) throw new ErrorNegocio("El valor de la UF debe ser mayor que cero.");
  return dividirRedondeando(clp * FACTOR, v);
}

export function formatear(texto: string | bigint, moneda: Moneda): string {
  const u = typeof texto === "bigint" ? texto : aUnidades(texto);
  const abs = u < 0n ? -u : u;
  const entero = (abs / FACTOR).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  let dec = (abs % FACTOR).toString().padStart(ESCALA, "0").slice(0, DECIMALES[moneda]);
  if (moneda === "UF") dec = dec.replace(/0{1,2}$/, "");
  const cifra = `${u < 0n ? "−" : ""}${entero}${dec ? `,${dec}` : ""}`;
  return moneda === "CLP" ? `$ ${cifra}` : `${moneda === "USD" ? "US$" : "UF"} ${cifra}`;
}
/** Para rellenar un campo editable. */
export const formatearCampo = (texto: string) => aTexto(aUnidades(texto)).replace(".", ",");
export const formatearPuntos = (puntos: string) => `${formatearCampo(puntos)} %`;
