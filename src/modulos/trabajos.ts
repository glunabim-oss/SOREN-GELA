import { and, eq, sql } from "drizzle-orm";
import { operacion } from "@/contratos/operacion";
import { bd, enTransaccion } from "@/datos/conexion";
import * as t from "@/datos/esquema";
import { ErrorNegocio, ErrorNoEncontrado, ErrorPermiso } from "@/dominio/errores";
import { hoy, sumarDias } from "@/dominio/fechas";
import { contexto, enContexto, nuevaCorrelacion } from "@/observabilidad/contexto";
import { describirError, registrar } from "@/observabilidad/registro";
import { idProceso, instalacion } from "@/observabilidad/version";
import { limpiarVencidos } from "./identidad";
import { informarFallo } from "./incidentes";
import { type Actor, auditar, exigir, filas, paginar, puede } from "./nucleo";
import { limpiarRegistros } from "./soporte";

/**
 * Cola de trabajos sobre PostgreSQL.
 * - La clave de idempotencia es única: encolar dos veces lo mismo no lo ejecuta dos veces.
 * - El efecto y la marca de "correcto" se confirman en la misma transacción.
 * - Al agotar los reintentos queda en revisión manual, visible en Dirección.
 */
export type TipoTrabajo = keyof typeof MANEJADORES;
export const NOMBRE_TRABAJO: Record<string, string> = { "alertas.evaluar": "Evaluar alertas", "mantenimiento.limpiar": "Limpiar sesiones vencidas" };

export async function encolar(e: { tipo: TipoTrabajo; organizacionId?: string; clave: string; datos?: Record<string, unknown>; desde?: Date }) {
  await bd().insert(t.trabajos).values({ tipo: e.tipo, organizacionId: e.organizacionId ?? null, claveIdempotencia: e.clave, datos: e.datos ?? {}, correlacion: contexto()?.correlacion ?? nuevaCorrelacion(), ...(e.desde ? { ejecutarDesde: e.desde } : {}) }).onConflictDoNothing();
}

const MANEJADORES = {
  "alertas.evaluar": (x: { organizacionId: string | null }) => evaluarAlertas(x.organizacionId!),
  "mantenimiento.limpiar": async () => { await limpiarVencidos(); await limpiarRegistros(); return "Registros vencidos eliminados"; },
};

const MINUTOS_BLOQUEO = 5;
/** Toma y ejecuta un trabajo. Devuelve falso si no había ninguno disponible. */
export async function ejecutarSiguiente(manejadores: Record<string, (x: { organizacionId: string | null; datos: Record<string, unknown> }) => Promise<string>> = MANEJADORES): Promise<boolean> {
  const [j] = await filas<{ id: string; tipo: string; organizacion_id: string | null; datos: Record<string, unknown>; intentos: number; max_intentos: number; correlacion: string | null }>(sql`
    update trabajos set estado = 'ejecutando', intentos = intentos + 1, bloqueado_hasta = now() + make_interval(mins => ${MINUTOS_BLOQUEO})
    where id = (select id from trabajos where (estado = 'en_cola' and ejecutar_desde <= now()) or (estado = 'ejecutando' and bloqueado_hasta < now())
                order by ejecutar_desde for update skip locked limit 1)
    returning id, tipo, organizacion_id, datos, intentos, max_intentos, correlacion`);
  if (!j) return false;
  await enContexto({ correlacion: j.correlacion ?? nuevaCorrelacion(), superficie: "worker", trabajoId: j.id, intento: j.intentos, organizacionId: j.organizacion_id ?? undefined, actorTipo: "sistema", operacion: `trabajo.${j.tipo}` }, () => ejecutar(j, manejadores));
  return true;
}
async function ejecutar(j: { id: string; tipo: string; organizacion_id: string | null; datos: Record<string, unknown>; intentos: number; max_intentos: number }, manejadores: Record<string, (x: { organizacionId: string | null; datos: Record<string, unknown> }) => Promise<string>>) {
  const inicio = performance.now();
  // Un intento que quedó en curso es de un proceso que murió a mitad: su efecto se deshizo con la transacción.
  await bd().update(t.trabajoIntentos).set({ resultado: "interrumpido", fin: new Date() }).where(and(eq(t.trabajoIntentos.trabajoId, j.id), eq(t.trabajoIntentos.resultado, "en_curso")));
  const [intento] = await bd().insert(t.trabajoIntentos).values({ trabajoId: j.id, numero: j.intentos, proceso: idProceso("worker"), version: instalacion.version }).returning({ id: t.trabajoIntentos.id });
  const cerrar = (d: { resultado: string; codigoError?: string; error?: string }) => bd().update(t.trabajoIntentos).set({ ...d, fin: new Date() }).where(and(eq(t.trabajoIntentos.id, intento!.id), eq(t.trabajoIntentos.resultado, "en_curso")));
  try {
    await enTransaccion(async () => {
      const manejador = manejadores[j.tipo];
      if (!manejador) throw new Error(`No hay un proceso definido para "${j.tipo}".`);
      const resultado = await manejador({ organizacionId: j.organizacion_id, datos: j.datos });
      // Si otro proceso retomó el trabajo por demora, este deshace sus efectos.
      const [propio] = await bd().update(t.trabajos).set({ estado: "correcto", resultado, terminadoEn: new Date(), bloqueadoHasta: null, ultimoError: null })
        .where(and(eq(t.trabajos.id, j.id), eq(t.trabajos.intentos, j.intentos), eq(t.trabajos.estado, "ejecutando"))).returning({ id: t.trabajos.id });
      if (!propio) throw new Error("El trabajo fue retomado por otro proceso.");
      await cerrar({ resultado: "correcto" });
    });
    registrar("info", "trabajo", { tipo: j.tipo, resultado: "correcto", ms: Math.round(performance.now() - inicio) });
  } catch (e) {
    const agotado = j.intentos >= j.max_intentos;
    const espera = Math.min(3600, 30 * 2 ** (j.intentos - 1));
    const { codigo } = await informarFallo(e), error = describirError(e).mensaje.slice(0, 500);
    await cerrar({ resultado: "error", codigoError: codigo, error });
    registrar(agotado ? "error" : "aviso", "trabajo", { tipo: j.tipo, resultado: agotado ? "revision_manual" : "reintento", codigo, esperaSegundos: agotado ? undefined : espera, ms: Math.round(performance.now() - inicio) });
    await bd().update(t.trabajos).set({
      estado: agotado ? "revision_manual" : "en_cola", ultimoError: error, bloqueadoHasta: null,
      ejecutarDesde: new Date(Date.now() + espera * 1000), terminadoEn: agotado ? new Date() : null,
    }).where(and(eq(t.trabajos.id, j.id), eq(t.trabajos.intentos, j.intentos), eq(t.trabajos.estado, "ejecutando")));
  }
}

/** Encola lo que toca en esta hora. Llamarlo muchas veces no repite trabajos. */
export async function programarPeriodicos(ahora = new Date()) {
  const hora = ahora.toISOString().slice(0, 13);
  for (const o of await bd().select({ id: t.organizaciones.id }).from(t.organizaciones)) await encolar({ tipo: "alertas.evaluar", organizacionId: o.id, clave: `alertas:${o.id}:${hora}` });
  await encolar({ tipo: "mantenimiento.limpiar", clave: `limpiar:${hora.slice(0, 10)}` });
}

export async function listarTrabajos(a: Actor, f: { estado?: string; pagina?: number } = {}) {
  exigir(a, "direccion.leer");
  return paginar<{ id: string; tipo: string; estado: string; intentos: number; max_intentos: number; resultado: string | null; ultimo_error: string | null; creado: string; terminado: string | null }>(sql`
    select id, tipo, estado, intentos, max_intentos, resultado, ultimo_error, creado_en as creado, terminado_en as terminado, count(*) over() as total_filas from trabajos
    where (organizacion_id = ${a.organizacionId} or organizacion_id is null) and ${f.estado ? sql`estado = ${f.estado}` : sql`true`} order by creado_en desc, id`, f.pagina);
}
/** Más allá de este número, volver a intentar no es una solución: hay que encontrar la causa. */
export const REINTENTOS_MANUALES = 3;
export const resolverTrabajo = operacion("trabajos.resolverTrabajo", async (a: Actor, id: string, accion: "reintentar" | "descartar") => {
  const direccion = puede(a, "direccion.aprobar"), soporte = puede(a, "soporte.reintentar");
  if (!direccion && !(soporte && accion === "reintentar")) throw new ErrorPermiso();
  await enTransaccion(async () => {
    const [j] = await filas<{ tipo: string; reintentos: number }>(sql`select tipo, reintentos_manuales as reintentos from trabajos where id::text = ${id} and estado = 'revision_manual' and (organizacion_id = ${a.organizacionId} or (organizacion_id is null and ${soporte})) for update`);
    if (!j) throw new ErrorNoEncontrado("El trabajo en revisión");
    if (accion === "reintentar" && j.reintentos >= REINTENTOS_MANUALES) throw new ErrorNegocio(`Ya se reintentó ${REINTENTOS_MANUALES} veces a mano. Hay que investigar la causa antes de insistir.`, "limite_reintentos");
    await bd().update(t.trabajos).set(accion === "reintentar" ? { estado: "en_cola", intentos: 0, ejecutarDesde: new Date(), terminadoEn: null, reintentosManuales: j.reintentos + 1 } : { estado: "descartado", terminadoEn: new Date() }).where(eq(t.trabajos.id, id));
    await auditar(a, { accion: `trabajo.${accion}`, entidad: "trabajo", entidadId: id, resumen: `${accion === "reintentar" ? "Volvió a encolar" : "Descartó"} "${NOMBRE_TRABAJO[j.tipo] ?? j.tipo}"` });
  });
});
export const solicitarAlertas = operacion("trabajos.solicitarAlertas", async (a: Actor) => {
  exigir(a, "direccion.leer");
  await encolar({ tipo: "alertas.evaluar", organizacionId: a.organizacionId, clave: `alertas:${a.organizacionId}:manual:${new Date().toISOString().slice(0, 16)}` });
});

/** Calcula las condiciones vigentes, abre las nuevas y cierra las que dejaron de cumplirse. */
export async function evaluarAlertas(organizacionId: string): Promise<string> {
  const f = hoy();
  const vigentes = await filas<{ clave: string; permiso: string; gravedad: string; mensaje: string; enlace: string; proyecto_id: string | null }>(sql`
    select 'cuota:' || q.id as clave, 'finanzas.leer' as permiso, 'alta' as gravedad, 'Cuota ' || q.numero || ' de ' || p.codigo || ' vencida sin cobro completo' as mensaje, '/proyectos/' || p.id || '/finanzas' as enlace, p.id as proyecto_id
      from cuotas_situacion q join proyectos p on p.id = q.proyecto_id where q.organizacion_id = ${organizacionId} and q.anulada_en is null and q.cobrado < q.total_pactado and q.fecha_prevista < ${f}
    union all
    select 'presupuesto:' || pr.id, 'comercial.leer', case when pr.vigente_hasta < ${f} then 'alta' else 'media' end, 'Presupuesto v' || pr.version || ' de ' || o.nombre || case when pr.vigente_hasta < ${f} then ' venció' else ' vence pronto' end, '/comercial/oportunidades?elemento=' || o.id, null
      from presupuestos pr join oportunidades o on o.id = pr.oportunidad_id where pr.organizacion_id = ${organizacionId} and pr.estado = 'enviado' and o.estado not in ('ganada','perdida') and pr.vigente_hasta <= ${sumarDias(f, 7)}
    union all
    select 'tareas:' || p.id, 'proyectos.leer', 'media', count(*) || case when count(*) = 1 then ' tarea atrasada en ' else ' tareas atrasadas en ' end || p.codigo, '/proyectos/' || p.id, p.id
      from tareas ta join proyectos p on p.id = ta.proyecto_id where ta.organizacion_id = ${organizacionId} and p.estado = 'en_desarrollo' and ta.estado not in ('completada','cancelada') and ta.vence < ${f} group by p.id
    union all
    select 'gasto:' || g.id, 'finanzas.leer', case when g.vence < ${f} then 'alta' else 'media' end, g.concepto || case when g.vence < ${f} then ' está vencido' else ' vence pronto' end, '/finanzas/gastos?elemento=' || g.id, g.proyecto_id
      from gastos g where g.organizacion_id = ${organizacionId} and g.estado in ('pendiente','aprobado') and g.vence <= ${sumarDias(f, 5)}
    union all
    select 'trabajo:' || j.id, 'direccion.leer', 'alta', 'Una automatización necesita revisión manual', '/direccion/automatizaciones', null
      from trabajos j where j.organizacion_id = ${organizacionId} and j.estado = 'revision_manual'`);
  const abiertas = await bd().select().from(t.alertas).where(and(eq(t.alertas.organizacionId, organizacionId), sql`${t.alertas.resueltaEn} is null`));
  const claves = new Map(vigentes.map((v) => [v.clave, v]));
  let cerradas = 0;
  for (const al of abiertas) {
    const v = claves.get(al.clave);
    if (!v) { await bd().update(t.alertas).set({ resueltaEn: new Date() }).where(eq(t.alertas.id, al.id)); cerradas++; }
    else if (v.mensaje !== al.mensaje || v.gravedad !== al.gravedad) await bd().update(t.alertas).set({ mensaje: v.mensaje, gravedad: v.gravedad }).where(eq(t.alertas.id, al.id));
  }
  const existentes = new Set(abiertas.map((x) => x.clave));
  const nuevas = vigentes.filter((v) => !existentes.has(v.clave));
  if (nuevas.length) await bd().insert(t.alertas).values(nuevas.map(({ proyecto_id, ...v }) => ({ ...v, organizacionId, proyectoId: proyecto_id }))).onConflictDoNothing();
  return `${nuevas.length} nuevas, ${cerradas} resueltas, ${vigentes.length} vigentes`;
}
