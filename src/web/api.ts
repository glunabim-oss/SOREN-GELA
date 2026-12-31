import "server-only";
import { sql } from "drizzle-orm";
import { bd, enTransaccion } from "@/datos/conexion";
import * as t from "@/datos/esquema";
import { ErrorConflicto, ErrorNegocio, ErrorNoAutenticado, ErrorPermiso, ErrorValidacion } from "@/dominio/errores";
import { actorDeCredencial, leerSesion, sha256 } from "@/modulos/identidad";
import type { Actor } from "@/modulos/nucleo";
import { aError } from "./ejecutar";
import { nombreCookie } from "./sesion";

interface Contexto { actor: Actor; params: Record<string, string>; query: URLSearchParams; cuerpo: Record<string, unknown> }
interface Respuesta { estado?: number; cuerpo: unknown }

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
  return async (req: Request, { params }: { params: Promise<Record<string, string>> }): Promise<Response> => {
    try {
      const actor = await autenticar(req);
      const base = { actor, params: await params, query: new URL(req.url).searchParams };
      if (req.method === "GET") return Response.json(await manejador({ ...base, cuerpo: {} }), { headers: { "Cache-Control": "no-store" } });

      const crudo = await req.text();
      if (crudo.length > 200_000) throw new ErrorNegocio("El cuerpo supera el tamaño permitido.", "cuerpo_excesivo", 413);
      let cuerpo: Record<string, unknown>;
      try { cuerpo = crudo ? JSON.parse(crudo) : {}; } catch { throw new ErrorValidacion({}, "El cuerpo no es JSON válido."); }
      if (!cuerpo || typeof cuerpo !== "object" || Array.isArray(cuerpo)) throw new ErrorValidacion({}, "El cuerpo debe ser un objeto JSON.");
      const clave = req.headers.get("idempotency-key");
      if (!clave || clave.length > 200) throw new ErrorNegocio("Incluye la cabecera Idempotency-Key en toda escritura.", "falta_idempotencia", 400);
      const quien = `${actor.tipo}:${actor.id}`;
      const huella = sha256(`${req.method} ${new URL(req.url).pathname}\n${crudo}`);
      const r = await enTransaccion(async (): Promise<Respuesta> => {
        await bd().execute(sql`select pg_advisory_xact_lock(hashtextextended(${`${quien}:${clave}`}, 0))`);
        const [previa] = await bd().select().from(t.idempotencia).where(sql`${t.idempotencia.organizacionId} = ${actor.organizacionId} and ${t.idempotencia.actor} = ${quien} and ${t.idempotencia.clave} = ${clave}`);
        if (previa) {
          if (previa.huella !== huella) throw new ErrorConflicto("Esa Idempotency-Key ya se usó con otra petición.");
          return { estado: previa.estadoHttp, cuerpo: previa.respuesta };
        }
        const cuerpoRespuesta = JSON.parse(JSON.stringify((await manejador({ ...base, cuerpo })) ?? {}));
        await bd().insert(t.idempotencia).values({ organizacionId: actor.organizacionId, actor: quien, clave, huella, estadoHttp: estadoExito, respuesta: cuerpoRespuesta });
        return { estado: estadoExito, cuerpo: cuerpoRespuesta };
      });
      return Response.json(r.cuerpo, { status: r.estado });
    } catch (e) {
      const { error, campos, codigo } = aError(e);
      return Response.json({ error: { codigo: codigo ?? "interno", mensaje: error, ...(campos ? { campos } : {}) } }, { status: e instanceof ErrorNegocio ? e.estadoHttp : 500 });
    }
  };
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
