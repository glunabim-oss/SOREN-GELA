import { abrirDocumentoPublicado } from "@/modulos/portal";
import { servirArchivo } from "@/web/api";
import { visitanteActual } from "@/web/sesion";

export const GET = async (req: Request, { params }: { params: Promise<{ version: string }> }) =>
  servirArchivo("portal", req, "Tu acceso terminó. Abre de nuevo el enlace que recibiste.", async () => { const v = await visitanteActual(); return v && abrirDocumentoPublicado(v, (await params).version); });
