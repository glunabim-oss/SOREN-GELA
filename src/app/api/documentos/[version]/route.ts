import { ErrorNegocio } from "@/dominio/errores";
import { abrirVersion } from "@/modulos/documentos";
import { descarga } from "@/web/api";
import { sesionActual } from "@/web/sesion";

export async function GET(_: Request, { params }: { params: Promise<{ version: string }> }) {
  const s = await sesionActual();
  if (!s) return new Response("Debes iniciar sesión.", { status: 401 });
  try { const { version, contenido } = await abrirVersion(s.actor, (await params).version); return descarga(version, contenido); }
  catch (e) { if (e instanceof ErrorNegocio) return new Response(e.message, { status: e.estadoHttp }); console.error("[documentos]", e); return new Response("No se pudo abrir el archivo.", { status: 500 }); }
}
