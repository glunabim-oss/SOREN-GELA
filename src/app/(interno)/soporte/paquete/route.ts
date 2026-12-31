import { generarPaquete } from "@/modulos/soporte";
import { servirTexto } from "@/web/api";
import { sesionActual } from "@/web/sesion";
/** Se descarga con la propia sesión. Por POST: deja constancia en la auditoría, así que no debe dispararse con un enlace. */
export async function POST(req: Request) {
  if (req.headers.get("origin") !== new URL(process.env.URL_GESTION!).origin) return new Response("Origen no permitido.", { status: 403 });
  const s = await sesionActual();
  if (!s || s.debeCambiarClave) return new Response("Debes iniciar sesión.", { status: 401 });
  let nombre = "soren-diagnostico.json";
  const r = await servirTexto(req, "application/json", async () => { const p = await generarPaquete(s.actor); nombre = p.nombre; return p.contenido; });
  if (r.ok) r.headers.set("Content-Disposition", `attachment; filename="${nombre}"`);
  return r;
}
