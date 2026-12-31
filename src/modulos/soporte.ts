import { and, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { operacion } from "@/contratos/operacion";
import { bd, enTransaccion } from "@/datos/conexion";
import * as t from "@/datos/esquema";
import { ALERTAS_TECNICAS, type ClaveAlerta } from "@/dominio/alertas-tecnicas";
import { ErrorNoEncontrado } from "@/dominio/errores";
import { almacen } from "@/integraciones/almacen";
import { avisar, hayCanal } from "@/integraciones/avisos";
import { type recursos, textoPrometheus } from "@/observabilidad/metricas";
import { describirError, registrar, sanear } from "@/observabilidad/registro";
import { artefacto, instalacion } from "@/observabilidad/version";
import { EN_CURSO, ESTADOS_DESPLIEGUE, type EstadoDespliegue } from "@/dominio/entregas";
import diario from "@/datos/migraciones/meta/_journal.json";
import { comprobarConsistencia, type ResultadoConsistencia } from "./consistencia";
import { type Actor, auditar, exigir, filas, validar, zTexto } from "./nucleo";

/* ---------- Dependencias ---------- */
/** Una respuesta por intervalo: consultar la salud muchas veces no puede convertirse en carga para la base ni el almacenamiento. */
function conMemoria<T>(segundos: number, fn: () => Promise<T>) {
  let hasta = 0, valor: Promise<T> | undefined;
  return () => { if (!valor || Date.now() >= hasta) { hasta = Date.now() + segundos * 1000; valor = fn().catch((e) => { valor = undefined; throw e; }); } return valor; };
}
const probar = async (nombre: string, fn: () => Promise<unknown>) => { try { await fn(); return true; } catch (e) { registrar("aviso", "salud.dependencia", { dependencia: nombre, error: describirError(e) }); return false; } };
export const baseResponde = conMemoria(5, () => probar("base", () => bd().execute(sql`select 1`)));
export const almacenResponde = conMemoria(30, () => probar("almacen", async () => (await almacen()).comprobar()));

/* ---------- Estado técnico ---------- */
interface Latido { id: string; tipo: string; version: string; revision: string; ambiente: string; iniciado: string; segundos: number; detenido: string | null; detalle: { almacen?: boolean; recursos?: ReturnType<typeof recursos>; solicitudes?: { solicitudes: number; fallos: number; p95Ms: number | null } } }
export interface EstadoTecnico {
  instalacion: typeof instalacion;
  procesos: Latido[];
  cola: { en_cola: number; ejecutando: number; revision_manual: number; espera_segundos: number };
  incidentesAbiertos: number;
  respaldo: { ultimo: string | null; horas: number | null; externo_horas: number | null; restauracion: string | null; restauracion_dias: number | null };
  baseMb: number;
  /** Migraciones aplicadas en la base y las que trae esta versión. */
  esquema: { base: number; codigo: number; ultima: string };
  /** El último intento que cambió algo o lo intentó; los avisos de versión disponible no cuentan. */
  despliegue: { estado: EstadoDespliegue; version: string; minutos: number } | null;
}
/** Todo lo que se sabe de la plataforma leyendo solo sus tablas técnicas. */
export async function estadoTecnico(): Promise<EstadoTecnico> {
  const procesos = await filas<Latido>(sql`select distinct on (tipo) id, tipo, version, revision, ambiente, iniciado_en as iniciado, extract(epoch from now() - latido_en)::int as segundos, detenido_en as detenido, detalle
    from procesos where latido_en > now() - interval '7 days' order by tipo, latido_en desc`);
  const [cola] = await filas<EstadoTecnico["cola"]>(sql`select count(*) filter (where estado = 'en_cola')::int as en_cola, count(*) filter (where estado = 'ejecutando')::int as ejecutando, count(*) filter (where estado = 'revision_manual')::int as revision_manual,
    coalesce(extract(epoch from now() - min(ejecutar_desde) filter (where estado = 'en_cola' and ejecutar_desde < now())), 0)::int as espera_segundos from trabajos where estado in ('en_cola','ejecutando','revision_manual')`);
  const [inc] = await filas<{ n: number }>(sql`select count(*)::int as n from incidentes where resuelto_en is null`);
  const [respaldo] = await filas<EstadoTecnico["respaldo"]>(sql`select max(creado_en) filter (where tipo = 'respaldo') as ultimo, (extract(epoch from now() - max(creado_en) filter (where tipo = 'respaldo')) / 3600)::int as horas,
    (extract(epoch from now() - max(creado_en) filter (where tipo = 'respaldo' and externo)) / 3600)::int as externo_horas, max(creado_en) filter (where tipo = 'restauracion') as restauracion,
    (extract(epoch from now() - max(creado_en) filter (where tipo = 'restauracion')) / 86400)::int as restauracion_dias from respaldos where correcto`);
  const [tam] = await filas<{ mb: number }>(sql`select (pg_database_size(current_database()) / 1048576)::int as mb`);
  const [esq] = await filas<{ n: number }>(sql`select count(*)::int as n from drizzle.__drizzle_migrations`);
  const [des] = await filas<NonNullable<EstadoTecnico["despliegue"]>>(sql`select estado, version, (extract(epoch from now() - creado_en) / 60)::int as minutos from despliegue_eventos where estado not in ('disponible', 'programada') order by id desc limit 1`);
  return { esquema: { base: esq!.n, codigo: diario.entries.length, ultima: diario.entries.at(-1)!.tag }, despliegue: des ?? null, instalacion, procesos, cola: cola!, incidentesAbiertos: inc!.n, respaldo: respaldo!, baseMb: tam!.mb };
}

const SEGUNDOS_SIN_LATIDO = 180;
export interface Condicion { clave: ClaveAlerta; detalle: string }
/** Qué condiciones de alerta se cumplen ahora. Función pura sobre el estado, para poder probar cada umbral. */
export function condiciones(e: EstadoTecnico, extra: { arranques?: { tipo: string; n: number }[]; repetidos?: number; inconsistencias?: number } = {}): Condicion[] {
  const r: Condicion[] = [], agregar = (clave: ClaveAlerta, detalle: string) => r.push({ clave, detalle }), instalado = e.instalacion.ambiente === "produccion" || e.instalacion.ambiente === "revision";
  for (const tipo of ["worker", "gestion", "portal"] as const) {
    const p = e.procesos.find((x) => x.tipo === tipo);
    // En desarrollo no todos los procesos están en marcha; en un servidor sí deben estarlo.
    if (p ? p.segundos > SEGUNDOS_SIN_LATIDO && (instalado || !p.detenido) : instalado) agregar(`proceso_${tipo}`, p ? `Último latido hace ${Math.round(p.segundos / 60)} minutos` : "Nunca ha informado");
  }
  const vivos = e.procesos.filter((p) => p.segundos <= SEGUNDOS_SIN_LATIDO);
  for (const x of extra.arranques ?? []) if (x.n > 3) agregar("reinicios_repetidos", `${x.tipo}: ${x.n} arranques en 15 minutos`);
  const sinAlmacen = vivos.filter((p) => p.detalle.almacen === false).map((p) => p.tipo);
  if (sinAlmacen.length) agregar("almacen_no_disponible", `Lo informa: ${sinAlmacen.join(", ")}`);
  for (const p of vivos) {
    const s = p.detalle.solicitudes;
    if (s && s.fallos >= 5 && s.fallos >= s.solicitudes * 0.05) agregar("tasa_de_fallos", `${p.tipo}: ${s.fallos} de ${s.solicitudes} solicitudes`);
    if (s && s.solicitudes >= 20 && (s.p95Ms ?? 0) > 3000) agregar("respuesta_lenta", `${p.tipo}: ${((s.p95Ms ?? 0) / 1000).toFixed(1).replace(".", ",")} segundos`);
  }
  // Los tres procesos corren en el mismo servidor: basta la medida más reciente.
  const m = vivos.toSorted((a, b) => a.segundos - b.segundos).find((p) => p.detalle.recursos)?.detalle.recursos;
  if (m?.disco) { const libre = (m.disco.libreMb / m.disco.totalMb) * 100; if (libre < 15) agregar(libre < 5 ? "disco_critico" : "disco_bajo", `${Math.floor(libre)} % libre`); }
  if (m && m.memoriaLibreMb / m.memoriaTotalMb < 0.1) agregar("memoria_baja", `${m.memoriaLibreMb} MB disponibles`);
  if (m && m.carga > m.nucleos * 2) agregar("procesador_saturado", `Carga ${m.carga} con ${m.nucleos} núcleos`);
  if (extra.repetidos) agregar("fallo_repetido", `${extra.repetidos} ${extra.repetidos === 1 ? "incidente" : "incidentes"}`);
  if (e.cola.espera_segundos > 600) agregar("cola_atrasada", `El más antiguo espera hace ${Math.round(e.cola.espera_segundos / 60)} minutos`);
  if (e.cola.revision_manual) agregar("trabajos_en_revision", `${e.cola.revision_manual} en revisión`);
  if (instalado) {
    if (e.respaldo.horas === null || e.respaldo.horas > 26) agregar("respaldo_atrasado", e.respaldo.horas === null ? "Todavía no hay ninguno" : `El último tiene ${e.respaldo.horas} horas`);
    if (e.respaldo.externo_horas === null || e.respaldo.externo_horas > 50) agregar("respaldo_solo_local", e.respaldo.externo_horas === null ? "Ninguna copia ha salido del servidor" : `La última externa tiene ${e.respaldo.externo_horas} horas`);
    if (e.respaldo.restauracion_dias === null || e.respaldo.restauracion_dias > 35) agregar("restauracion_sin_verificar", e.respaldo.restauracion_dias === null ? "Nunca se ha verificado" : `Hace ${e.respaldo.restauracion_dias} días`);
  }
  if (e.esquema.base < e.esquema.codigo) agregar("esquema_atrasado", `La base tiene ${e.esquema.base} migraciones y esta versión espera ${e.esquema.codigo}`);
  const d = e.despliegue;
  if (d && (d.estado === "fallida" || d.estado === "revertida")) agregar("despliegue_fallido", `La versión ${d.version} terminó ${ESTADOS_DESPLIEGUE[d.estado].toLowerCase()}`);
  if (d && EN_CURSO.includes(d.estado) && d.minutos > 30) agregar("despliegue_fallido", `La versión ${d.version} lleva ${d.minutos} minutos ${ESTADOS_DESPLIEGUE[d.estado].toLowerCase()}`);
  if (extra.inconsistencias) agregar("datos_inconsistentes", `${extra.inconsistencias} ${extra.inconsistencias === 1 ? "comprobación" : "comprobaciones"} con casos`);
  return r;
}
const consistenciaPorHora = conMemoria(3600, comprobarConsistencia);
export async function condicionesActuales(estado?: EstadoTecnico, consistencia?: ResultadoConsistencia[]) {
  const e = estado ?? (await estadoTecnico());
  const arranques = await filas<{ tipo: string; n: number }>(sql`select tipo, count(*)::int as n from procesos where iniciado_en > now() - interval '15 minutes' group by tipo`);
  const [rep] = await filas<{ n: number }>(sql`select count(*)::int as n from incidentes where resuelto_en is null and ocurrencias >= 10 and ultimo_en > now() - interval '15 minutes'`);
  return condiciones(e, { arranques, repetidos: rep!.n, inconsistencias: (consistencia ?? (await consistenciaPorHora())).filter((x) => x.casos).length });
}

/**
 * Compara las condiciones con las alertas vigentes: abre las que cumplieron su periodo y cierra las recuperadas.
 * Todo lo ocurrido en una evaluación sale en un solo aviso, y una alerta abierta no se vuelve a avisar.
 */
export async function evaluarAlertasTecnicas(actuales?: Condicion[]) {
  // Varias condiciones pueden compartir alerta (un proceso y otro): se agrupan en una.
  const porClave = new Map<ClaveAlerta, string>();
  for (const c of actuales ?? (await condicionesActuales())) porClave.set(c.clave, [porClave.get(c.clave), c.detalle].filter(Boolean).join("; "));
  const { abiertas, cerradas } = await enTransaccion(async () => {
    await bd().execute(sql`select pg_advisory_xact_lock(727367)`);
    const vigentes = await bd().select().from(t.alertasTecnicas).where(isNull(t.alertasTecnicas.resueltaEn)), ahora = new Date(), cerradas: typeof vigentes = [];
    for (const v of vigentes) {
      const detalle = porClave.get(v.clave as ClaveAlerta), def = ALERTAS_TECNICAS[v.clave as ClaveAlerta];
      if (detalle !== undefined && def) {
        const cumplida = +ahora - +v.observadaEn >= def.minutos * 60_000;
        await bd().update(t.alertasTecnicas).set({ mensaje: detalle, severidad: def.severidad, abiertaEn: v.abiertaEn ?? (cumplida ? ahora : null) }).where(eq(t.alertasTecnicas.id, v.id));
        porClave.delete(v.clave as ClaveAlerta);
      } else if (v.abiertaEn) { await bd().update(t.alertasTecnicas).set({ resueltaEn: ahora }).where(eq(t.alertasTecnicas.id, v.id)); if (v.avisadaEn) cerradas.push(v); }
      else await bd().delete(t.alertasTecnicas).where(eq(t.alertasTecnicas.id, v.id));
    }
    for (const [clave, mensaje] of porClave) await bd().insert(t.alertasTecnicas).values({ clave, mensaje, severidad: ALERTAS_TECNICAS[clave].severidad, observadaEn: ahora, abiertaEn: ALERTAS_TECNICAS[clave].minutos ? null : ahora });
    const abiertas = await filas<{ id: string; clave: ClaveAlerta; mensaje: string }>(sql`select id, clave, mensaje from alertas_tecnicas where resuelta_en is null and abierta_en is not null and avisada_en is null order by array_position(array['critica','alta','media'], severidad), clave`);
    return { abiertas, cerradas };
  });
  if ((abiertas.length || cerradas.length) && hayCanal()) {
    const linea = (x: { clave: string; mensaje: string }) => { const d = ALERTAS_TECNICAS[x.clave as ClaveAlerta]; return `[${d.severidad}] ${d.titulo}. ${x.mensaje}. Procedimiento: ${d.procedimiento}`; };
    await avisar([`SOREN (${instalacion.ambiente}, ${instalacion.version})`, ...abiertas.map(linea), ...cerradas.map((x) => `[recuperada] ${ALERTAS_TECNICAS[x.clave as ClaveAlerta]?.titulo ?? x.clave}`)].join("\n"));
    if (abiertas.length) await bd().update(t.alertasTecnicas).set({ avisadaEn: new Date() }).where(sql`${t.alertasTecnicas.id} in (${sql.join(abiertas.map((x) => sql`${x.id}::uuid`), sql`, `)})`);
  }
  return { nuevas: abiertas.length, recuperadas: cerradas.length };
}

/** Conserva lo necesario para diagnosticar y evita que las tablas técnicas crezcan sin fin. La auditoría no se toca. */
export async function limpiarRegistros() {
  for (const q of [
    sql`delete from trabajos where estado in ('correcto','descartado') and terminado_en < now() - interval '90 days'`,
    sql`delete from alertas where resuelta_en < now() - interval '180 days'`,
    sql`delete from alertas_tecnicas where resuelta_en < now() - interval '180 days'`,
    sql`update incidentes set resuelto_en = now() where resuelto_en is null and ultimo_en < now() - interval '30 days'`,
    sql`delete from incidentes where resuelto_en < now() - interval '180 days'`,
    sql`delete from procesos where latido_en < now() - interval '7 days'`,
  ]) await bd().execute(q);
}

/* ---------- Panel de soporte ---------- */
export async function panelSoporte(a: Actor) {
  exigir(a, "soporte.diagnosticar");
  const estado = await estadoTecnico(), consistencia = await comprobarConsistencia();
  return {
    artefacto, despliegues: await despliegues(), estado, consistencia, actuales: await condicionesActuales(estado, consistencia), canal: hayCanal(), almacen: await almacenResponde(),
    alertas: await filas<{ id: string; clave: string; severidad: string; mensaje: string; abierta: string; resuelta: string | null }>(sql`select id, clave, severidad, mensaje, abierta_en as abierta, resuelta_en as resuelta from alertas_tecnicas where abierta_en is not null order by resuelta_en desc nulls first, abierta_en desc limit 15`),
    trabajos: await filas<{ id: string; tipo: string; estado: string; codigo: string | null; error: string | null; correlacion: string | null; creado: string; reintentos: number; propio: boolean }>(sql`select j.id, j.tipo, j.estado, i.codigo_error as codigo, i.error, j.correlacion, j.creado_en as creado, j.reintentos_manuales as reintentos, (j.organizacion_id is null or j.organizacion_id = ${a.organizacionId}) as propio
      from trabajos j left join lateral (select codigo_error, error from trabajo_intentos where trabajo_id = j.id order by inicio desc limit 1) i on true where j.estado = 'revision_manual' or (j.estado = 'en_cola' and j.intentos > 0) order by j.creado_en desc limit 25`),
    incidentes: await filas<{ id: string; codigo: string; operacion: string | null; superficie: string; dependencia: string | null; mensaje: string; correlacion: string; ocurrencias: number; ultimo: string; resuelto: string | null; version: string }>(sql`select id, codigo, operacion, superficie, dependencia, mensaje, correlacion, ocurrencias, ultimo_en as ultimo, resuelto_en as resuelto, version from incidentes order by resuelto_en is not null, ultimo_en desc limit 25`),
    respaldos: await filas<{ id: string; tipo: string; correcto: boolean; bytes: string | null; externo: boolean; detalle: string | null; creado: string }>(sql`select id, tipo, correcto, bytes, externo, detalle, creado_en as creado from respaldos order by creado_en desc limit 10`),
  };
}

export interface Despliegue { id: string; version: string; anterior: string | null; revision: string; digest: string | null; origen: string; estado: EstadoDespliegue; detalle: string | null; esquema: number | null; respaldo: string | null; inicio: string; actualizado: string; pasos: { estado: EstadoDespliegue; en: string }[] }
/** Un despliegue por fila, con su último estado y los pasos por los que pasó. */
const despliegues = () => filas<Despliegue>(sql`select u.despliegue as id, u.version, u.version_anterior as anterior, u.revision, u.digest, u.origen, u.estado, u.detalle, u.esquema, g.respaldo, g.inicio, u.creado_en as actualizado, g.pasos
  from (select distinct on (despliegue) * from despliegue_eventos order by despliegue, id desc) u
  join lateral (select max(respaldo) as respaldo, min(creado_en) as inicio, json_agg(json_build_object('estado', estado, 'en', creado_en) order by id) as pasos from despliegue_eventos where despliegue = u.despliegue) g on true order by u.id desc limit 10`);

/** Todo lo que dejó una solicitud. No muestra el resumen ni los cambios: eso exige el permiso de cada área. */
export async function rastrear(a: Actor, codigo: string) {
  exigir(a, "soporte.diagnosticar");
  const c = codigo.trim().toLowerCase();
  if (!/^[\w-]{8,64}$/.test(c)) return null;
  const patron = `${c.replace(/[\\%_]/g, "\\$&")}%`;
  return {
    eventos: await filas<{ id: string; momento: string; operacion: string | null; accion: string; entidad: string; actor_tipo: string; correlacion: string }>(sql`select id, creado_en as momento, operacion, accion, entidad, actor_tipo, correlacion from auditoria where correlacion like ${patron} and organizacion_id = ${a.organizacionId} order by creado_en limit 100`),
    trabajos: await filas<{ id: string; tipo: string; estado: string; numero: number | null; inicio: string | null; fin: string | null; resultado: string | null; codigo: string | null; correlacion: string }>(sql`select coalesce(i.id, j.id) as id, j.tipo, j.estado, i.numero, i.inicio, i.fin, i.resultado, i.codigo_error as codigo, j.correlacion from trabajos j left join trabajo_intentos i on i.trabajo_id = j.id
      where j.correlacion like ${patron} and (j.organizacion_id is null or j.organizacion_id = ${a.organizacionId}) order by j.creado_en, i.inicio limit 100`),
    despliegues: (await despliegues()).filter((d) => d.id.startsWith(c)),
    incidentes: await filas<{ id: string; codigo: string; operacion: string | null; mensaje: string; ocurrencias: number; ultimo: string; correlacion: string }>(sql`select id, codigo, operacion, mensaje, ocurrencias, ultimo_en as ultimo, correlacion from incidentes where correlacion like ${patron} or mensaje like ${`%(código ${c})`} order by ultimo_en desc limit 20`),
  };
}

export const atenderIncidente = operacion("soporte.atenderIncidente", async (a: Actor, id: string, entrada: unknown) => {
  exigir(a, "soporte.diagnosticar");
  const d = validar(z.object({ nota: zTexto(500) }), entrada);
  if (!z.uuid().safeParse(id).success) throw new ErrorNoEncontrado("El incidente");
  await enTransaccion(async () => {
    const [x] = await bd().update(t.incidentes).set({ resueltoEn: new Date() }).where(and(eq(t.incidentes.id, id), isNull(t.incidentes.resueltoEn))).returning({ codigo: t.incidentes.codigo });
    if (!x) throw new ErrorNoEncontrado("El incidente abierto");
    await auditar(a, { accion: "soporte.incidente_atendido", entidad: "soporte", entidadId: id, resumen: `Atendió el incidente "${x.codigo}"`, cambios: { nota: d.nota } });
  });
});

/** Archivo para entregar a quien dé soporte. Se arma con campos elegidos uno por uno y además pasa por el saneado del registro. */
export const generarPaquete = operacion("soporte.generarPaquete", async (a: Actor) => {
  exigir(a, "soporte.diagnosticar");
  const p = await panelSoporte(a), definida = (v: string) => Boolean(process.env[v]);
  const migraciones = await filas<{ n: number }>(sql`select count(*)::int as n from information_schema.tables where table_schema = 'public'`);
  const paquete = {
    aviso: "Diagnóstico técnico de SOREN. No contiene secretos, nombres de clientes, importes ni documentos.", generadoEn: new Date().toISOString(), instalacion, artefacto, esquema: p.estado.esquema, despliegues: p.despliegues.map(({ id, ...x }) => ({ codigo: id.slice(0, 8), ...x })), entorno: { node: process.version, plataforma: process.platform },
    // Solo si está definida: nunca su valor.
    configuracion: Object.fromEntries(["DATABASE_URL", "S3_BUCKET", "S3_ACCESS_KEY_ID", "AVISOS_WEBHOOK", "SOPORTE_TOKEN"].map((v) => [`define ${v.toLowerCase().replaceAll("_", " ")}`, definida(v)])),
    dependencias: { base: true, almacen: p.almacen }, base: { mb: p.estado.baseMb, tablas: migraciones[0]!.n },
    procesos: p.estado.procesos.map(({ id: _, ...x }) => x), cola: p.estado.cola, respaldo: p.estado.respaldo,
    condiciones: p.actuales.map((x) => ({ condicion: x.clave, detalle: x.detalle })), alertas: p.alertas.map(({ id: _, clave, ...x }) => ({ condicion: clave, ...x })),
    trabajos: p.trabajos.map(({ propio: _, ...x }) => x), incidentes: p.incidentes, respaldos: p.respaldos.map(({ id: _, ...x }) => x),
    consistencia: p.consistencia.map(({ clave, ...x }) => ({ comprobacion: clave, ...x })),
  };
  await auditar(a, { accion: "soporte.paquete", entidad: "soporte", resumen: "Generó un paquete de diagnóstico" });
  return { nombre: `soren-diagnostico-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "")}.json`, contenido: JSON.stringify(sanear(paquete), null, 2) };
});

/* ---------- Para el monitor externo ---------- */
export async function detalleParaMonitor() {
  const e = await estadoTecnico(), c = await condicionesActuales(e);
  return { ...e, almacen: await almacenResponde(), problemas: c.map((x) => ({ codigo: x.clave, severidad: ALERTAS_TECNICAS[x.clave].severidad, detalle: x.detalle, procedimiento: ALERTAS_TECNICAS[x.clave].procedimiento })) };
}
export async function metricasPrometheus() {
  const e = await estadoTecnico(), m = e.procesos.toSorted((a, b) => a.segundos - b.segundos).find((p) => p.detalle.recursos)?.detalle.recursos;
  const uno = (nombre: string, ayuda: string, valor: number | null | undefined) => (valor === null || valor === undefined ? [] : [{ nombre, ayuda, valores: [{ valor }] }]);
  return textoPrometheus([
    { nombre: "soren_instalacion", ayuda: "Versión instalada", valores: [{ etiquetas: { ...instalacion }, valor: 1 }] },
    { nombre: "soren_esquema", ayuda: "Migraciones aplicadas en la base y esperadas por la versión", valores: [{ etiquetas: { en: "base" }, valor: e.esquema.base }, { etiquetas: { en: "version" }, valor: e.esquema.codigo }] },
    { nombre: "soren_latido_segundos", ayuda: "Segundos desde el último latido", valores: e.procesos.map((p) => ({ etiquetas: { proceso: p.tipo }, valor: p.segundos })) },
    { nombre: "soren_trabajos", ayuda: "Trabajos por estado", valores: (["en_cola", "ejecutando", "revision_manual"] as const).map((k) => ({ etiquetas: { estado: k }, valor: e.cola[k] })) },
    ...uno("soren_cola_espera_segundos", "Espera del trabajo más antiguo", e.cola.espera_segundos), ...uno("soren_incidentes_abiertos", "Incidentes sin atender", e.incidentesAbiertos), ...uno("soren_base_mb", "Tamaño de la base", e.baseMb),
    ...uno("soren_almacen_disponible", "Almacenamiento de archivos", Number(await almacenResponde())), ...uno("soren_respaldo_horas", "Horas desde el último respaldo correcto", e.respaldo.horas), ...uno("soren_respaldo_externo_horas", "Horas desde la última copia externa", e.respaldo.externo_horas),
    ...uno("soren_restauracion_dias", "Días desde la última restauración verificada", e.respaldo.restauracion_dias), ...uno("soren_disco_libre_mb", "Espacio libre", m?.disco?.libreMb), ...uno("soren_memoria_libre_mb", "Memoria disponible", m?.memoriaLibreMb), ...uno("soren_carga", "Carga del procesador", m?.carga),
  ]);
}
