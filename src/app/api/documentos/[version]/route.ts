import { abrirVersion } from "@/modulos/documentos";
import { servirArchivo } from "@/web/api";
import { sesionActual } from "@/web/sesion";

export const GET = async (req: Request, { params }: { params: Promise<{ version: string }> }) =>
  servirArchivo("gestion", req, "Debes iniciar sesión.", async () => { const s = await sesionActual(); return s && !s.debeCambiarClave ? abrirVersion(s.actor, (await params).version) : null; });
