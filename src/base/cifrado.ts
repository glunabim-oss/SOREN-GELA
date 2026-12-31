import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from "node:crypto";

/**
 * Cifrado de lo que SOREN debe volver a leer, y huella de códigos cortos que una huella simple no protegería.
 * La clave vive en el entorno y no en la base: quien obtenga un respaldo no puede usar los segundos factores.
 */
function claveDe(uso: string) {
  const c = process.env.CLAVE_SEGUNDO_FACTOR ?? "";
  if (!/^[0-9a-f]{64}$/i.test(c)) throw new Error("CLAVE_SEGUNDO_FACTOR falta o no tiene 64 caracteres hexadecimales.");
  return Buffer.from(hkdfSync("sha256", Buffer.from(c, "hex"), "", uso, 32));
}
/** `dueno` queda ligado al texto cifrado: copiarlo a la fila de otra persona lo vuelve ilegible. */
export function cifrar(datos: Buffer, dueno: string): string {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", claveDe("cifrado"), iv).setAAD(Buffer.from(dueno)), x = Buffer.concat([c.update(datos), c.final()]);
  return ["v1", iv, c.getAuthTag(), x].map((p) => (typeof p === "string" ? p : p.toString("base64url"))).join(".");
}
export function descifrar(texto: string, dueno: string): Buffer {
  const [version, iv, sello, x] = texto.split(".");
  if (version !== "v1" || !iv || !sello || !x) throw new Error("Texto cifrado con un formato desconocido.");
  const d = createDecipheriv("aes-256-gcm", claveDe("cifrado"), Buffer.from(iv, "base64url"), { authTagLength: 16 }).setAAD(Buffer.from(dueno)).setAuthTag(Buffer.from(sello, "base64url"));
  return Buffer.concat([d.update(Buffer.from(x, "base64url")), d.final()]);
}
export const huellaConClave = (texto: string) => createHmac("sha256", claveDe("huella")).update(texto).digest("hex");
