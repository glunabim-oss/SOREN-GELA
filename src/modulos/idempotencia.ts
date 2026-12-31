import { and, eq, sql } from "drizzle-orm";
import { sha256 } from "@/base/huella";
import { bd, enTransaccion } from "@/datos/conexion";
import * as t from "@/datos/esquema";
import { ErrorConflicto } from "@/dominio/errores";
import type { Actor } from "./nucleo";

export interface Respuesta { estado: number; cuerpo: unknown; repetida: boolean }
/**
 * Ejecuta una escritura una sola vez por clave. La respuesta se guarda en la misma transacción que el efecto:
 * no puede existir una sin el otro. Dos peticiones simultáneas con la misma clave se atienden en orden.
 */
export async function unaVez(a: Actor, clave: string, contenido: string, estado: number, fn: () => Promise<unknown>): Promise<Respuesta> {
  const quien = `${a.tipo}:${a.id}`, huella = sha256(contenido);
  return enTransaccion(async () => {
    await bd().execute(sql`select pg_advisory_xact_lock(hashtextextended(${`${quien}:${clave}`}, 0))`);
    const [previa] = await bd().select().from(t.idempotencia).where(and(eq(t.idempotencia.organizacionId, a.organizacionId), eq(t.idempotencia.actor, quien), eq(t.idempotencia.clave, clave)));
    if (previa) {
      if (previa.huella !== huella) throw new ErrorConflicto("Esa Idempotency-Key ya se usó con otra petición.");
      return { estado: previa.estadoHttp, cuerpo: previa.respuesta, repetida: true };
    }
    const cuerpo = JSON.parse(JSON.stringify((await fn()) ?? {})) as unknown;
    await bd().insert(t.idempotencia).values({ organizacionId: a.organizacionId, actor: quien, clave, huella, estadoHttp: estado, respuesta: cuerpo });
    return { estado, cuerpo, repetida: false };
  });
}
