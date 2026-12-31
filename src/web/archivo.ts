import "server-only";
import type { Archivo } from "@/modulos/documentos";
export async function archivoDe(f: FormData, campo = "archivo"): Promise<Archivo | null> {
  const x = f.get(campo);
  return x instanceof File && x.size > 0 ? { nombre: x.name, tipoMime: x.type || "application/octet-stream", datos: Buffer.from(await x.arrayBuffer()) } : null;
}
