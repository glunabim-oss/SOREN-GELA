import "server-only";
import { ErrorNegocio, ErrorNoAutenticado, ErrorPermiso, ErrorValidacion } from "@/dominio/errores";
import { unaVez } from "@/modulos/idempotencia";
import { actorDeCredencial, leerSesion } from "@/modulos/identidad";
import { informarFallo } from "@/modulos/incidentes";
import type { Actor } from "@/modulos/nucleo";
import { estadoHttp } from "@/observabilidad/clasificar";
import { contexto, esCorrelacion, type Superficie } from "@/observabilidad/contexto";
import { nombreCookie } from "./sesion";
import { enSolicitud } from "./solicitud";

interface Contexto { actor: Actor; params: Record<string, string>; query: URLSearchParams; cuerpo: Record<string, unknown> }

async function autenticar(req: Request): Promise<Actor> {
  const auth = req.headers.get("authorization");
  if (auth) {
    const actor = /^Bearer /i.test(auth) ? await actorDeCredencial(auth.slice(7).trim()) : null;
    if (!actor) throw new ErrorNoAutenticado("La credencial no es válida, venció o fue revocada.");
    return actor;
  }
  const cookie = req.headers.get("cookie")?.split(/;\s*/).find((c) => c.startsWith(`${nombreCookie("gestion")}=`));
  const sesion = cookie ? await leerSesion(cookie.slice(cookie.indexOf("=") + 1)) : null;
  if (!sesion || sesion.debeCambiarClave) throw new ErrorNoAutenticado();
  // Con cookie, una escritura debe venir de la propia aplicación.
  if (req.method !== "GET" && req.headers.get("origin") !== new URL(process.env.URL_GESTION!).origin) throw new ErrorPermiso("Origen no permitido.");
  return sesion.actor;
}

/**
 * Entrada común de la API v1: autentica, valida el cuerpo y traduce errores.
 * Toda escritura exige Idempotency-Key: repetir la petición devuelve la primera respuesta sin repetir el efecto.
 */
export function api(manejador: (c: Contexto) => Promise<unknown>, estadoExito = 200) {
  return (req: Request, { params }: { params: Promise<Record<string, string>> }): Promise<Response> => {
    const externa = req.headers.get("x-solicitud");
    return enSolicitud("api", req.headers, async () => {
      try {
        const actor = await autenticar(req), c = contexto()!;
        Object.assign(c, { organizacionId: actor.organizacionId, actorTipo: actor.tipo, actorId: actor.id });
        const base = { actor, params: await params, query: new URL(req.url).searchParams };
        if (req.method === "GET") return { valor: Response.json(await manejador({ ...base, cuerpo: {} }), { headers: cabeceras() }) };

        const crudo = await req.text();
        if (crudo.length > 200_000) throw new ErrorNegocio("El cuerpo supera el tamaño permitido.", "cuerpo_excesivo");
        let cuerpo: Record<string, unknown>;
        try { cuerpo = crudo ? JSON.parse(crudo) : {}; } catch { throw new ErrorValidacion({}, "El cuerpo no es JSON válido."); }
        if (!cuerpo || typeof cuerpo !== "object" || Array.isArray(cuerpo)) throw new ErrorValidacion({}, "El cuerpo debe ser un objeto JSON.");
        const clave = req.headers.get("idempotency-key");
        if (!clave || clave.length > 200) throw new ErrorNegocio("Incluye la cabecera Idempotency-Key en toda escritura.", "falta_idempotencia");
        const r = await unaVez(actor, clave, `${req.method} ${new URL(req.url).pathname}\n${crudo}`, estadoExito, () => manejador({ ...base, cuerpo }));
        return { valor: Response.json(r.cuerpo, { status: r.estado, headers: { ...cabeceras(), "Idempotency-Replayed": String(r.repetida) } }) };
      } catch (e) {
        const f = await informarFallo(e), campos = e instanceof ErrorNegocio ? e.campos : undefined;
        return { fallo: f, valor: Response.json({ error: { codigo: f.codigo, mensaje: f.mensaje ?? "Fallo no previsto. No se guardó nada.", ...(campos ? { campos } : {}), correlacion: f.correlacion } }, { status: estadoHttp(f.codigo), headers: cabeceras() }) };
      }
    }, esCorrelacion(externa) ? externa : undefined);
  };
}
const cabeceras = () => ({ "Cache-Control": "no-store", "X-Correlacion": contexto()!.correlacion });

/** Entrada común de las descargas: el archivo se abre recién después de autorizar. */
export function servirArchivo(superficie: Superficie, req: Request, sinSesion: string, abrir: () => Promise<{ version: Parameters<typeof descarga>[0]; contenido: ReadableStream<Uint8Array> } | null>) {
  return enSolicitud(superficie, req.headers, async () => {
    try { const r = await abrir(); return { valor: r ? descarga(r.version, r.contenido) : new Response(sinSesion, { status: 401 }) }; }
    catch (e) { const f = await informarFallo(e); return { fallo: f, valor: new Response(f.tecnico ? `No se pudo abrir el archivo. Código ${f.correlacion.slice(0, 8)}.` : f.mensaje, { status: estadoHttp(f.codigo) }) }; }
  });
}
export const pagina = <T extends object>(p: { filas: T[]; total: number; pagina: number; paginas: number }) => ({
  datos: p.filas.map((f) => { const { total_filas: _, ...r } = f as T & { total_filas?: unknown }; return r; }), pagina: p.pagina, paginas: p.paginas, total: p.total,
});
/** Descarga privada: sin caché compartida y siempre como adjunto. */
export function descarga(v: { nombreArchivo: string; tipoMime: string; bytes: number }, contenido: ReadableStream<Uint8Array>) {
  return new Response(contenido, { headers: {
    "Content-Type": "application/octet-stream", "Content-Length": String(v.bytes), "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(v.nombreArchivo)}`,
  } });
}
export const servirTexto = (req: Request, tipo: string, fn: () => Promise<string>, extra: Record<string, string> = {}) => enSolicitud("gestion", req.headers, async () => {
  try { return { valor: new Response(await fn(), { headers: { "Content-Type": tipo, ...cabeceras(), ...extra } }) }; }
  catch (e) { const f = await informarFallo(e); return { fallo: f, valor: Response.json({ codigo: f.codigo, correlacion: f.correlacion }, { status: estadoHttp(f.codigo) }) }; }
});
