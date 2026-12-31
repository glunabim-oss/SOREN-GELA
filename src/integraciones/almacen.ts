import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, rm, stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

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

let instancia: Promise<Almacen> | undefined;
export const almacen = () => (instancia ??= process.env.ALMACEN === "s3" ? crearS3() : Promise.resolve(new AlmacenDisco(process.env.ALMACEN_DIRECTORIO || "./almacen")));
