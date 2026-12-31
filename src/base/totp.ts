import { createHmac, timingSafeEqual } from "node:crypto";

/** Códigos temporales de 6 dígitos, RFC 6238: los mismos que generan Google Authenticator, Microsoft Authenticator o 1Password. */
const ALFABETO = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567", SEGUNDOS = 30;
export function base32(b: Buffer): string {
  let bits = 0, valor = 0, s = "";
  for (const x of b) { valor = (valor << 8) | x; bits += 8; while (bits >= 5) { bits -= 5; s += ALFABETO[(valor >>> bits) & 31]; } valor &= (1 << bits) - 1; }
  return bits ? s + ALFABETO[(valor << (5 - bits)) & 31] : s;
}
export const pasoEn = (ms: number) => Math.floor(ms / 1000 / SEGUNDOS);
export function codigoEn(secreto: Buffer, paso: number): string {
  const n = Buffer.alloc(8); n.writeBigUInt64BE(BigInt(paso));
  const h = createHmac("sha1", secreto).update(n).digest(), i = h[19]! & 15;
  return String((h.readUInt32BE(i) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}
/** El intervalo al que corresponde el código, o null. Tolera un intervalo de diferencia entre los relojes. */
export function pasoDelCodigo(secreto: Buffer, codigo: string, ms = Date.now()): number | null {
  if (!/^\d{6}$/.test(codigo)) return null;
  let r: number | null = null;
  for (const d of [-1, 0, 1]) { const p = pasoEn(ms) + d; if (timingSafeEqual(Buffer.from(codigoEn(secreto, p)), Buffer.from(codigo))) r = p; }
  return r;
}
export const direccionTotp = (secreto: Buffer, cuenta: string, emisor: string) => `otpauth://totp/${encodeURIComponent(emisor)}:${encodeURIComponent(cuenta)}?secret=${base32(secreto)}&issuer=${encodeURIComponent(emisor)}&algorithm=SHA1&digits=6&period=${SEGUNDOS}`;
