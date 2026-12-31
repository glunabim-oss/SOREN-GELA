import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, rm, stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { ErrorDependencia } from "@/dominio/errores";

/** Almacenamiento de archivos. El dominio solo conoce claves; nunca rutas ni direcciones públicas. */
export interface Almacen {
  guardar(clave: string, datos: Buffer, tipoMime: string): Promise<void>;
  abrir(clave: string): Promise<ReadableStream<Uint8Array>>;
  borrar(clave: string): Promise<void>;
  comprobar(): Promise<void>;
}

class AlmacenDisco implements Almacen {
  constructor(private raiz: string) {}
  private ruta(clave: string) {
    const r = path.resolve(this.raiz, clave);
    if (!r.startsWith(path.resolve(this.raiz) + path.sep)) throw new Error("Clave de almacenamiento inválida.");
    return r;
  }
  async guardar(clave: string, datos: Buffer) {
    await mkdir(path.dirname(this.ruta(clave)), { recursive: true });
    await pipeline(Readable.from([datos]), createWriteStream(this.ruta(clave), { flags: "wx" }));
  }
  async abrir(clave: string) {
    await stat(this.ruta(clave));
    return Readable.toWeb(createReadStream(this.ruta(clave))) as ReadableStream<Uint8Array>;
  }
  async borrar(clave: string) { await rm(this.ruta(clave), { force: true }); }
  async comprobar() { await mkdir(this.raiz, { recursive: true }); }
}

async function crearS3(): Promise<Almacen> {
  const { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, HeadBucketCommand } = await import("@aws-sdk/client-s3");
  const e = process.env;
  for (const v of ["S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"]) if (!e[v]) throw new Error(`Falta la variable ${v}.`);
  const Bucket = e.S3_BUCKET!;
  const s3 = new S3Client({
    region: e.S3_REGION || "auto", endpoint: e.S3_ENDPOINT || undefined, forcePathStyle: e.S3_FORCE_PATH_STYLE !== "false",
    credentials: { accessKeyId: e.S3_ACCESS_KEY_ID!, secretAccessKey: e.S3_SECRET_ACCESS_KEY! },
    // Sin límites, un proveedor caído dejaría peticiones colgadas y agotaría el servidor.
    requestHandler: { connectionTimeout: 5000, requestTimeout: 60_000 }, maxAttempts: 3,
    // Varios proveedores compatibles no aceptan las sumas de verificación nuevas de AWS.
    requestChecksumCalculation: "WHEN_REQUIRED", responseChecksumValidation: "WHEN_REQUIRED",
  });
  return {
    async guardar(Key, Body, ContentType) { await s3.send(new PutObjectCommand({ Bucket, Key, Body, ContentType })); },
    async abrir(Key) { return (await s3.send(new GetObjectCommand({ Bucket, Key }))).Body!.transformToWebStream() as ReadableStream<Uint8Array>; },
    async borrar(Key) { await s3.send(new DeleteObjectCommand({ Bucket, Key })); },
    async comprobar() { await s3.send(new HeadBucketCommand({ Bucket })); },
  };
}

/** Traduce los fallos del proveedor: quien use el almacén no necesita saber cuál es. La clave no se incluye en el mensaje. */
export function conErroresPropios(x: Almacen): Almacen {
  const traducir = <A extends unknown[], R>(fn: (...a: A) => Promise<R>) => async (...a: A): Promise<R> => {
    try { return await fn(...a); } catch (e) {
      const { name = "", code = "" } = e as { name?: string; code?: string };
      const causa = new Error([name, code].filter(Boolean).join(" ") || "Error del almacenamiento");
      if (code === "ENOENT" || name === "NoSuchKey" || name === "NotFound") throw new ErrorDependencia("almacen", "archivo_ausente", "El archivo no está disponible en el almacenamiento.", causa);
      throw new ErrorDependencia("almacen", "almacen_no_disponible", "El almacenamiento de archivos no responde. No se guardó nada; vuelve a intentarlo en unos minutos.", causa);
    }
  };
  return { guardar: traducir(x.guardar.bind(x)), abrir: traducir(x.abrir.bind(x)), borrar: traducir(x.borrar.bind(x)), comprobar: traducir(x.comprobar.bind(x)) };
}
let instancia: Promise<Almacen> | undefined;
export const almacen = () => (instancia ??= (process.env.ALMACEN === "s3" ? crearS3() : Promise.resolve(new AlmacenDisco(process.env.ALMACEN_DIRECTORIO || "./almacen"))).then(conErroresPropios));
/** Solo para los arneses: usar un almacén que falla. Devuelve cómo reponer el anterior. */
export function sustituirAlmacen(x: Almacen) { const previo = instancia; instancia = Promise.resolve(conErroresPropios(x)); return () => { instancia = previo; }; }
