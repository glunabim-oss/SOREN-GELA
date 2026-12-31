import { ErrorNegocio } from "@/dominio/errores";
import { abrirDocumentoPublicado } from "@/modulos/portal";
import { descarga } from "@/web/api";
import { visitanteActual } from "@/web/sesion";

export async function GET(_: Request, { params }: { params: Promise<{ version: string }> }) {
  const v = await visitanteActual();
  if (!v) return new Response("Tu acceso terminó. Abre de nuevo el enlace que recibiste.", { status: 401 });
  try { const { version, contenido } = await abrirDocumentoPublicado(v, (await params).version); return descarga(version, contenido); }
  catch (e) { if (e instanceof ErrorNegocio) return new Response(e.message, { status: e.estadoHttp }); console.error("[portal]", e); return new Response("No se pudo abrir el archivo.", { status: 500 }); }
}
