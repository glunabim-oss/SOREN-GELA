import { sql } from "drizzle-orm";
import { sha256 } from "@/base/huella";
import { bd } from "@/datos/conexion";
import type { CodigoError } from "@/dominio/errores";
import { clasificar } from "@/observabilidad/clasificar";
import { contexto, nuevaCorrelacion, operacionDe } from "@/observabilidad/contexto";
import { recursos, resumenReciente } from "@/observabilidad/metricas";
import { describirError, registrar } from "@/observabilidad/registro";
import { idProceso, instalacion } from "@/observabilidad/version";

export interface Fallo { codigo: CodigoError; mensaje?: string; correlacion: string; tecnico: boolean }
/** Lo que varía entre dos ocurrencias del mismo fallo (identificadores, números) no debe abrir otro incidente. */
const comun = (m: string) => m.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, "#").replace(/\d+/g, "#");

/**
 * Punto único donde termina un error que nadie más resolverá. Los previstos solo se devuelven clasificados;
 * los técnicos quedan en el registro y como incidente. Nunca lanza: informar un fallo no puede causar otro.
 */
export async function informarFallo(e: unknown, extra: { operacion?: string; codigoPantalla?: string } = {}): Promise<Fallo> {
  const c = contexto(), { codigo, dependencia, tecnico, mensaje } = clasificar(e), correlacion = c?.correlacion ?? nuevaCorrelacion();
  if (!tecnico) return { codigo, mensaje, correlacion, tecnico };
  const operacion = operacionDe(e) ?? extra.operacion ?? c?.operacion ?? null, error = describirError(e);
  registrar("error", "fallo", { codigo, dependencia, fallo: operacion, pantalla: extra.codigoPantalla, error });
  try {
    await bd().execute(sql`select registrar_incidente(${sha256([codigo, operacion, c?.superficie, comun(error.mensaje)].join("|"))}, ${codigo}, ${operacion}, ${c?.superficie ?? "comando"}, ${dependencia ?? null}, ${extra.codigoPantalla ? `${error.mensaje.slice(0, 460)} (código ${extra.codigoPantalla})` : error.mensaje}, ${correlacion},
      ${c?.organizacionId ?? null}::uuid, ${c?.actorTipo ?? null}, ${instalacion.version}, ${instalacion.revision}, ${instalacion.ambiente})`);
  } catch (x) { registrar("aviso", "incidente.no_guardado", { error: describirError(x) }); }
  return { codigo, mensaje, correlacion, tecnico };
}

const iniciado = new Date();
/** Señal periódica de que el proceso sigue vivo, con sus medidas recientes. */
export async function latir(tipo: string, detalle: Record<string, unknown> = {}, detenido = false) {
  const datos = { ...detalle, recursos: recursos(), solicitudes: resumenReciente() };
  await bd().execute(sql`select registrar_latido(${idProceso(tipo)}, ${tipo}, ${instalacion.version}, ${instalacion.revision}, ${instalacion.ambiente}, ${iniciado.toISOString()}::timestamptz, ${JSON.stringify(datos)}::jsonb, ${detenido})`);
}
