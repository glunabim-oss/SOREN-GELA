import { createHash, randomBytes } from "node:crypto";
export const sha256 = (v: string | Buffer) => createHash("sha256").update(v).digest("hex");
/** 256 bits al azar, apto para direcciones. Solo se guarda su huella. */
export const nuevoToken = () => randomBytes(32).toString("base64url");
