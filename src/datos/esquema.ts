import { sql } from "drizzle-orm";
import { COLORES_ETIQUETA, LISTA_TIPOS, REGISTROS_COLUMNA, type ColorEtiqueta, type RegistroColumna, type TipoColumna } from "../dominio/columnas";
import { ESTADOS_DESPLIEGUE, type EstadoDespliegue } from "../dominio/entregas";
import { type ContenidoVista, type IdTablero, LISTA_TABLEROS } from "../dominio/vistas";
import {
  type AnyPgColumn, bigint, boolean, check, date, foreignKey, index, integer, jsonb, numeric, pgTable, primaryKey, text, timestamp, unique, uniqueIndex, uuid,
} from "drizzle-orm/pg-core";

/* ---------- Utilidades de columnas ---------- */
const id = () => uuid().primaryKey().defaultRandom();
const momento = () => timestamp({ withTimezone: true, mode: "date" });
const creado = () => momento().notNull().defaultNow();
const actualizado = () => momento().notNull().defaultNow().$onUpdate(() => new Date());
const importe = () => numeric({ precision: 18, scale: 4 });
/** Puntos porcentuales: 19 = 19 %. */
const puntos = () => numeric({ precision: 7, scale: 4 });
const org = () => uuid().notNull().references(() => organizaciones.id);
const lista = (valores: readonly string[]) => sql.raw(valores.map((v) => `'${v}'`).join(", "));
const enLista = (nombre: string, col: AnyPgColumn, valores: readonly string[]) => check(nombre, sql`${col} in (${lista(valores)})`);
const monedaValida = (nombre: string, col: AnyPgColumn) => enLista(nombre, col, ["CLP", "UF", "USD"]);

/* ---------- Identidad ---------- */
export const organizaciones = pgTable("organizaciones", {
  id: id(),
  nombre: text().notNull(),
  /** Marca visible en toda la interfaz: los datos no son reales. */
  esDemostracion: boolean().notNull().default(false),
  impuestoPuntos: puntos().notNull().default("19"),
  /** Todas las personas deben confirmar su ingreso con un código de su celular. */
  exigeSegundoFactor: boolean().notNull().default(true),
  creadoEn: creado(),
});

export const usuarios = pgTable("usuarios", {
  id: id(),
  correo: text().notNull(),
  nombre: text().notNull(),
  claveHash: text().notNull(),
  debeCambiarClave: boolean().notNull().default(false),
  creadoEn: creado(),
}, (t) => [uniqueIndex("usuarios_correo_unico").on(sql`lower(${t.correo})`)]);

export const membresias = pgTable("membresias", {
  organizacionId: org(),
  usuarioId: uuid().notNull().references(() => usuarios.id),
  roles: text().array().notNull(),
  activa: boolean().notNull().default(true),
  creadoEn: creado(),
}, (t) => [primaryKey({ columns: [t.organizacionId, t.usuarioId] }), check("membresias_con_rol", sql`cardinality(${t.roles}) > 0`)]);

export const sesiones = pgTable("sesiones", {
  tokenHash: text().primaryKey(),
  usuarioId: uuid().notNull().references(() => usuarios.id),
  organizacionId: org(),
  /** Con un segundo factor activo, una sesión que no lo presentó no vale, sin importar cómo se haya abierto. */
  conSegundoFactor: boolean().notNull().default(false),
  expiraEn: momento().notNull(),
  creadoEn: creado(),
}, (t) => [index().on(t.usuarioId)]);

/** Clave correcta, falta el código. Aparte de `sesiones`: nada que lea sesiones puede confundirlo con una. */
export const ingresosPendientes = pgTable("ingresos_pendientes", {
  tokenHash: text().primaryKey(),
  usuarioId: uuid().notNull().references(() => usuarios.id),
  organizacionId: org(),
  expiraEn: momento().notNull(),
  creadoEn: creado(),
}, (t) => [index().on(t.usuarioId)]);

/** El secreto se guarda cifrado con una clave que no está en la base. `nuevo` espera su primer código y no reemplaza al vigente hasta recibirlo. */
export const segundosFactores = pgTable("segundos_factores", {
  usuarioId: uuid().primaryKey().references(() => usuarios.id),
  secreto: text(),
  activadoEn: momento(),
  /** Último intervalo aceptado: un código sirve una sola vez. */
  ultimoPaso: bigint({ mode: "number" }),
  nuevo: text(),
  nuevoEn: momento(),
}, (t) => [
  check("segundos_factores_activo", sql`(${t.secreto} is null) = (${t.activadoEn} is null) and (${t.secreto} is null) = (${t.ultimoPaso} is null)`),
  check("segundos_factores_nuevo", sql`(${t.nuevo} is null) = (${t.nuevoEn} is null)`),
]);
export const codigosRespaldo = pgTable("codigos_respaldo", {
  usuarioId: uuid().notNull().references(() => usuarios.id),
  huella: text().notNull(),
  usadoEn: momento(),
  creadoEn: creado(),
}, (t) => [primaryKey({ columns: [t.usuarioId, t.huella] })]);

export const intentosAcceso = pgTable("intentos_acceso", {
  id: id(),
  clave: text().notNull(),
  creadoEn: creado(),
}, (t) => [index().on(t.clave, t.creadoEn)]);

export const credencialesServicio = pgTable("credenciales_servicio", {
  id: id(),
  organizacionId: org(),
  nombre: text().notNull(),
  prefijo: text().notNull().unique(),
  secretoHash: text().notNull(),
  permisos: text().array().notNull(),
  expiraEn: momento(),
  revocadaEn: momento(),
  ultimoUsoEn: momento(),
  creadaPor: uuid().references(() => usuarios.id),
  creadoEn: creado(),
});

/* ---------- Comercial ---------- */
export const clientes = pgTable("clientes", {
  id: id(),
  organizacionId: org(),
  nombre: text().notNull(),
  razonSocial: text(),
  rut: text(),
  giro: text(),
  direccion: text(),
  estado: text().notNull().default("activo"),
  notas: text(),
  creadoEn: creado(),
  actualizadoEn: actualizado(),
}, (t) => [
  enLista("clientes_estado", t.estado, ["activo", "inactivo", "bloqueado"]),
  uniqueIndex("clientes_rut_unico").on(t.organizacionId, t.rut).where(sql`${t.rut} is not null`),
  index().on(t.organizacionId, t.nombre),
]);

export const contactos = pgTable("contactos", {
  id: id(),
  clienteId: uuid().notNull().references(() => clientes.id),
  nombre: text().notNull(),
  cargo: text(),
  correo: text(),
  telefono: text(),
  archivadoEn: momento(),
  creadoEn: creado(),
}, (t) => [index().on(t.clienteId)]);

export const oportunidades = pgTable("oportunidades", {
  id: id(),
  organizacionId: org(),
  clienteId: uuid().notNull().references(() => clientes.id),
  nombre: text().notNull(),
  tipo: text().notNull().default("proyecto"),
  esLicitacion: boolean().notNull().default(false),
  estado: text().notNull().default("nueva"),
  responsableId: uuid().references(() => usuarios.id),
  origen: text(),
  alcance: text(),
  cierreEstimado: date({ mode: "string" }),
  motivoPerdida: text(),
  cerradaEn: momento(),
  creadoEn: creado(),
  actualizadoEn: actualizado(),
}, (t) => [
  enLista("oportunidades_estado", t.estado, ["nueva", "en_estudio", "propuesta_enviada", "pre_cierre", "ganada", "perdida"]),
  enLista("oportunidades_tipo", t.tipo, ["proyecto", "ejecucion", "mantencion"]),
  check("oportunidades_perdida_con_motivo", sql`${t.estado} <> 'perdida' or ${t.motivoPerdida} is not null`),
  index().on(t.organizacionId, t.estado),
  index().on(t.clienteId),
]);

export const seguimientos = pgTable("seguimientos", {
  id: id(),
  oportunidadId: uuid().notNull().references(() => oportunidades.id),
  detalle: text().notNull(),
  proximaAccion: text(),
  proximaFecha: date({ mode: "string" }),
  autorId: uuid().references(() => usuarios.id),
  creadoEn: creado(),
}, (t) => [index().on(t.oportunidadId)]);

export const presupuestos = pgTable("presupuestos", {
  id: id(),
  organizacionId: org(),
  oportunidadId: uuid().notNull().references(() => oportunidades.id),
  version: integer().notNull(),
  estado: text().notNull().default("borrador"),
  moneda: text().notNull(),
  neto: importe().notNull(),
  impuestoPuntos: puntos().notNull(),
  impuesto: importe().notNull(),
  total: importe().notNull(),
  vigenteHasta: date({ mode: "string" }),
  condiciones: text(),
  documentoVersionId: uuid().references((): AnyPgColumn => documentoVersiones.id),
  aprobadoEn: momento(),
  aprobadoPor: uuid().references(() => usuarios.id),
  creadoEn: creado(),
  actualizadoEn: actualizado(),
}, (t) => [
  unique("presupuestos_version_unica").on(t.oportunidadId, t.version),
  uniqueIndex("presupuestos_un_aprobado").on(t.oportunidadId).where(sql`${t.estado} = 'aprobado'`),
  enLista("presupuestos_estado", t.estado, ["borrador", "enviado", "aprobado", "rechazado", "reemplazado"]),
  monedaValida("presupuestos_moneda", t.moneda),
  check("presupuestos_cuadra", sql`${t.neto} > 0 and ${t.impuesto} >= 0 and ${t.total} = ${t.neto} + ${t.impuesto}`),
  check("presupuestos_clp_entero", sql`${t.moneda} <> 'CLP' or (${t.neto} = trunc(${t.neto}) and ${t.impuesto} = trunc(${t.impuesto}))`),
]);

export const presupuestoHitos = pgTable("presupuesto_hitos", {
  id: id(),
  presupuestoId: uuid().notNull().references(() => presupuestos.id, { onDelete: "cascade" }),
  numero: integer().notNull(),
  descripcion: text().notNull(),
  porcentaje: puntos().notNull(),
  /** Días desde la adjudicación en que se espera el cobro. */
  diasPlazo: integer(),
}, (t) => [
  unique("presupuesto_hitos_numero").on(t.presupuestoId, t.numero),
  check("presupuesto_hitos_porcentaje", sql`${t.porcentaje} > 0 and ${t.porcentaje} <= 100`),
]);

/* ---------- Operaciones ---------- */
export const correlativos = pgTable("correlativos", {
  organizacionId: org(),
  serie: text().notNull(),
  ultimo: integer().notNull().default(0),
}, (t) => [primaryKey({ columns: [t.organizacionId, t.serie] })]);

export const plantillas = pgTable("plantillas", {
  id: id(),
  organizacionId: org(),
  nombre: text().notNull(),
  descripcion: text(),
  archivadaEn: momento(),
  creadoEn: creado(),
}, (t) => [unique("plantillas_nombre_unico").on(t.organizacionId, t.nombre)]);

/** Una versión publicada no se modifica: los proyectos quedan vinculados a la versión con que nacieron. */
export const plantillaVersiones = pgTable("plantilla_versiones", {
  id: id(),
  plantillaId: uuid().notNull().references(() => plantillas.id),
  version: integer().notNull(),
  notas: text(),
  /** Fases → tareas → subtareas; se valida con zod al crear la versión. */
  contenido: jsonb().$type<FasePlantilla[]>().notNull(),
  creadoEn: creado(),
}, (t) => [unique("plantilla_versiones_unica").on(t.plantillaId, t.version)]);
export interface TareaPlantilla { titulo: string; dias?: number; entregable?: boolean; subtareas?: string[] }
export interface FasePlantilla { nombre: string; tareas: TareaPlantilla[] }

/** Entidad canónica del proyecto. Master, ficha, finanzas, dirección y portal leen esta misma fila. */
export const proyectos = pgTable("proyectos", {
  id: id(),
  organizacionId: org(),
  codigo: text().notNull(),
  codigoNormalizado: text().notNull(),
  nombre: text().notNull(),
  tipo: text().notNull().default("proyecto"),
  clienteId: uuid().notNull().references(() => clientes.id),
  /** Origen comercial. Nulo solo en proyectos migrados o internos. */
  oportunidadId: uuid().references(() => oportunidades.id),
  presupuestoId: uuid().references(() => presupuestos.id),
  plantillaVersionId: uuid().references(() => plantillaVersiones.id),
  /** Estado general. La fase técnica, el avance y el estado financiero son datos distintos. */
  estado: text().notNull().default("en_desarrollo"),
  estadoMotivo: text(),
  faseActualId: uuid().references((): AnyPgColumn => proyectoFases.id),
  prioridad: text().notNull().default("media"),
  responsableId: uuid().references(() => usuarios.id),
  alcance: text(),
  inicio: date({ mode: "string" }),
  terminoPrevisto: date({ mode: "string" }),
  cerradoEn: date({ mode: "string" }),
  creadoEn: creado(),
  actualizadoEn: actualizado(),
}, (t) => [
  unique("proyectos_codigo_unico").on(t.organizacionId, t.codigoNormalizado),
  unique("proyectos_oportunidad_unica").on(t.oportunidadId),
  unique("proyectos_id_cliente").on(t.id, t.clienteId),
  enLista("proyectos_estado", t.estado, ["en_desarrollo", "congelado", "terminado", "cancelado"]),
  enLista("proyectos_tipo", t.tipo, ["proyecto", "ejecucion", "mantencion"]),
  enLista("proyectos_prioridad", t.prioridad, ["baja", "media", "alta", "critica"]),
  index().on(t.organizacionId, t.estado),
]);

export const proyectoMiembros = pgTable("proyecto_miembros", {
  proyectoId: uuid().notNull().references(() => proyectos.id),
  usuarioId: uuid().notNull().references(() => usuarios.id),
  funcion: text(),
  creadoEn: creado(),
}, (t) => [primaryKey({ columns: [t.proyectoId, t.usuarioId] })]);

export const proyectoFases = pgTable("proyecto_fases", {
  id: id(),
  proyectoId: uuid().notNull().references((): AnyPgColumn => proyectos.id),
  orden: integer().notNull(),
  nombre: text().notNull(),
}, (t) => [unique("proyecto_fases_orden").on(t.proyectoId, t.orden)]);

/** proyectoId nulo = tarea general de Dirección. */
export const tareas = pgTable("tareas", {
  id: id(),
  organizacionId: org(),
  proyectoId: uuid().references(() => proyectos.id),
  faseId: uuid().references(() => proyectoFases.id),
  padreId: uuid().references((): AnyPgColumn => tareas.id),
  orden: integer().notNull().default(0),
  titulo: text().notNull(),
  detalle: text(),
  estado: text().notNull().default("pendiente"),
  prioridad: text().notNull().default("media"),
  responsableId: uuid().references(() => usuarios.id),
  inicio: date({ mode: "string" }),
  vence: date({ mode: "string" }),
  completadaEn: momento(),
  creadoEn: creado(),
  actualizadoEn: actualizado(),
}, (t) => [
  enLista("tareas_estado", t.estado, ["pendiente", "en_curso", "en_revision", "bloqueada", "completada", "cancelada"]),
  enLista("tareas_prioridad", t.prioridad, ["baja", "media", "alta", "critica"]),
  check("tareas_no_padre_de_si", sql`${t.padreId} is null or ${t.padreId} <> ${t.id}`),
  index().on(t.proyectoId), index().on(t.organizacionId, t.estado, t.vence), index().on(t.responsableId),
]);

export const tareaDependencias = pgTable("tarea_dependencias", {
  tareaId: uuid().notNull().references(() => tareas.id),
  requiereId: uuid().notNull().references(() => tareas.id),
}, (t) => [primaryKey({ columns: [t.tareaId, t.requiereId] }), check("tarea_dependencias_distintas", sql`${t.tareaId} <> ${t.requiereId}`)]);

export const hitos = pgTable("hitos", {
  id: id(),
  proyectoId: uuid().notNull().references(() => proyectos.id),
  nombre: text().notNull(),
  fecha: date({ mode: "string" }).notNull(),
  cumplidoEn: date({ mode: "string" }),
  creadoEn: creado(),
}, (t) => [index().on(t.proyectoId)]);

export const entregables = pgTable("entregables", {
  id: id(),
  proyectoId: uuid().notNull().references(() => proyectos.id),
  nombre: text().notNull(),
  estado: text().notNull().default("pendiente"),
  vence: date({ mode: "string" }),
  documentoId: uuid().references((): AnyPgColumn => documentos.id),
  creadoEn: creado(),
  actualizadoEn: actualizado(),
}, (t) => [index().on(t.proyectoId), enLista("entregables_estado", t.estado, ["pendiente", "en_revision", "observado", "aprobado", "entregado"])]);

export const entregableRevisiones = pgTable("entregable_revisiones", {
  id: id(),
  entregableId: uuid().notNull().references(() => entregables.id),
  numero: integer().notNull(),
  resultado: text().notNull(),
  observaciones: text(),
  autorId: uuid().references(() => usuarios.id),
  creadoEn: creado(),
}, (t) => [unique("entregable_revisiones_numero").on(t.entregableId, t.numero)]);

/* ---------- Documentos ---------- */
export const documentos = pgTable("documentos", {
  id: id(),
  organizacionId: org(),
  proyectoId: uuid().references(() => proyectos.id),
  oportunidadId: uuid().references(() => oportunidades.id),
  /** Los respaldos financieros solo se ven con permiso de finanzas. */
  ambito: text().notNull().default("proyecto"),
  titulo: text().notNull(),
  categoria: text().notNull().default("documento"),
  /** Enlace externo (carpeta, modelo en la nube). Excluyente con las versiones de archivo. */
  enlace: text(),
  archivadoEn: momento(),
  creadoPor: uuid().references(() => usuarios.id),
  creadoEn: creado(),
}, (t) => [
  index().on(t.proyectoId), index().on(t.oportunidadId),
  enLista("documentos_ambito", t.ambito, ["proyecto", "comercial", "finanzas"]),
]);

export const documentoVersiones = pgTable("documento_versiones", {
  id: id(),
  documentoId: uuid().notNull().references((): AnyPgColumn => documentos.id),
  numero: integer().notNull(),
  claveAlmacen: text().notNull().unique(),
  nombreArchivo: text().notNull(),
  tipoMime: text().notNull(),
  bytes: bigint({ mode: "number" }).notNull(),
  sha256: text().notNull(),
  subidoPor: uuid().references(() => usuarios.id),
  creadoEn: creado(),
}, (t) => [unique("documento_versiones_numero").on(t.documentoId, t.numero)]);

/* ---------- Finanzas ---------- */
/** Lo PACTADO. Nunca contiene lo recibido: eso está en cobros y cobro_aplicaciones. */
export const cuotas = pgTable("cuotas", {
  id: id(),
  organizacionId: org(),
  proyectoId: uuid().notNull().references(() => proyectos.id),
  presupuestoId: uuid().references(() => presupuestos.id),
  numero: integer().notNull(),
  descripcion: text().notNull(),
  porcentaje: puntos(),
  moneda: text().notNull(),
  netoPactado: importe().notNull(),
  impuestoPactado: importe().notNull(),
  totalPactado: importe().notNull(),
  fechaPrevista: date({ mode: "string" }),
  anuladaEn: momento(),
  anuladaMotivo: text(),
  creadoEn: creado(),
  actualizadoEn: actualizado(),
}, (t) => [
  unique("cuotas_numero_unico").on(t.proyectoId, t.numero),
  monedaValida("cuotas_moneda", t.moneda),
  check("cuotas_cuadra", sql`${t.netoPactado} > 0 and ${t.impuestoPactado} >= 0 and ${t.totalPactado} = ${t.netoPactado} + ${t.impuestoPactado}`),
  index().on(t.organizacionId, t.fechaPrevista),
]);

/** Dinero efectivamente RECIBIDO. Un error se anula con motivo; no se edita ni se borra. */
export const cobros = pgTable("cobros", {
  id: id(),
  organizacionId: org(),
  clienteId: uuid().notNull().references(() => clientes.id),
  fecha: date({ mode: "string" }).notNull(),
  moneda: text().notNull(),
  monto: importe().notNull(),
  /** Medio o cuenta por donde ingresó. */
  origen: text().notNull(),
  /** Número de transferencia, cheque o comprobante. */
  referencia: text().notNull(),
  documentoId: uuid().references(() => documentos.id),
  registradoPor: uuid().references(() => usuarios.id),
  anuladoEn: momento(),
  anuladoMotivo: text(),
  creadoEn: creado(),
}, (t) => [
  monedaValida("cobros_moneda", t.moneda),
  check("cobros_positivo", sql`${t.monto} > 0`),
  check("cobros_clp_entero", sql`${t.moneda} <> 'CLP' or ${t.monto} = trunc(${t.monto})`),
  uniqueIndex("cobros_referencia_unica").on(t.organizacionId, t.clienteId, t.origen, t.referencia).where(sql`${t.anuladoEn} is null`),
  index().on(t.organizacionId, t.fecha),
]);

export const cobroAplicaciones = pgTable("cobro_aplicaciones", {
  id: id(),
  cobroId: uuid().notNull().references(() => cobros.id),
  cuotaId: uuid().notNull().references(() => cuotas.id),
  /** Parte del cobro, en la moneda del cobro. */
  montoCobro: importe().notNull(),
  /** Lo que descuenta de la cuota, en la moneda de la cuota. */
  montoCuota: importe().notNull(),
  ufValor: importe(),
  ufFecha: date({ mode: "string" }),
  ufFuente: text(),
}, (t) => [
  unique("cobro_aplicaciones_unica").on(t.cobroId, t.cuotaId),
  check("cobro_aplicaciones_positiva", sql`${t.montoCobro} > 0 and ${t.montoCuota} > 0`),
  check("cobro_aplicaciones_uf", sql`${t.ufValor} is null or (${t.ufFecha} is not null and ${t.ufFuente} is not null)`),
  index().on(t.cuotaId),
]);

export const participantes = pgTable("participantes", {
  id: id(),
  organizacionId: org(),
  nombre: text().notNull(),
  tipo: text().notNull().default("persona"),
  usuarioId: uuid().references(() => usuarios.id),
  archivadoEn: momento(),
  creadoEn: creado(),
}, (t) => [unique("participantes_nombre_unico").on(t.organizacionId, t.nombre), enLista("participantes_tipo", t.tipo, ["persona", "empresa"])]);

/** Acuerdo de reparto por proyecto, versionado. Rige desde vigente_desde hasta el inicio del siguiente. */
export const acuerdos = pgTable("acuerdos", {
  id: id(),
  proyectoId: uuid().notNull().references(() => proyectos.id),
  version: integer().notNull(),
  vigenteDesde: date({ mode: "string" }).notNull(),
  notas: text(),
  creadoPor: uuid().references(() => usuarios.id),
  creadoEn: creado(),
}, (t) => [unique("acuerdos_version").on(t.proyectoId, t.version), unique("acuerdos_vigencia").on(t.proyectoId, t.vigenteDesde)]);

export const acuerdoPartes = pgTable("acuerdo_partes", {
  acuerdoId: uuid().notNull().references(() => acuerdos.id),
  participanteId: uuid().notNull().references(() => participantes.id),
  porcentaje: puntos().notNull(),
}, (t) => [primaryKey({ columns: [t.acuerdoId, t.participanteId] }), check("acuerdo_partes_rango", sql`${t.porcentaje} > 0 and ${t.porcentaje} <= 100`)]);

/** Reparto calculado sobre UN cobro aplicado. */
export const liquidaciones = pgTable("liquidaciones", {
  id: id(),
  organizacionId: org(),
  proyectoId: uuid().notNull().references(() => proyectos.id),
  aplicacionId: uuid().notNull().unique("liquidaciones_una_por_aplicacion").references(() => cobroAplicaciones.id),
  acuerdoId: uuid().notNull().references(() => acuerdos.id),
  moneda: text().notNull(),
  baseNeta: importe().notNull(),
  creadoPor: uuid().references(() => usuarios.id),
  creadoEn: creado(),
}, (t) => [index().on(t.proyectoId), monedaValida("liquidaciones_moneda", t.moneda)]);

export const liquidacionPartes = pgTable("liquidacion_partes", {
  id: id(),
  liquidacionId: uuid().notNull().references(() => liquidaciones.id),
  participanteId: uuid().notNull().references(() => participantes.id),
  porcentaje: puntos().notNull(),
  /** Lo que CORRESPONDE. Lo pagado está en liquidacion_pagos. */
  montoCorrespondiente: importe().notNull(),
}, (t) => [unique("liquidacion_partes_unica").on(t.liquidacionId, t.participanteId)]);

export const liquidacionPagos = pgTable("liquidacion_pagos", {
  id: id(),
  parteId: uuid().notNull().references(() => liquidacionPartes.id),
  fecha: date({ mode: "string" }).notNull(),
  monto: importe().notNull(),
  referencia: text().notNull(),
  registradoPor: uuid().references(() => usuarios.id),
  creadoEn: creado(),
}, (t) => [index().on(t.parteId), check("liquidacion_pagos_positivo", sql`${t.monto} > 0`), unique("liquidacion_pagos_referencia").on(t.parteId, t.referencia)]);

export const gastos = pgTable("gastos", {
  id: id(),
  organizacionId: org(),
  tipo: text().notNull(),
  concepto: text().notNull(),
  proyectoId: uuid().references(() => proyectos.id),
  /** A quién se reembolsa, si es una rendición. */
  participanteId: uuid().references(() => participantes.id),
  moneda: text().notNull(),
  monto: importe().notNull(),
  fecha: date({ mode: "string" }).notNull(),
  vence: date({ mode: "string" }),
  estado: text().notNull().default("pendiente"),
  pagadoFecha: date({ mode: "string" }),
  pagadoReferencia: text(),
  creadoPor: uuid().references(() => usuarios.id),
  creadoEn: creado(),
  actualizadoEn: actualizado(),
}, (t) => [
  enLista("gastos_tipo", t.tipo, ["proyecto", "fijo", "rendicion"]),
  enLista("gastos_estado", t.estado, ["pendiente", "aprobado", "pagado", "rechazado"]),
  monedaValida("gastos_moneda", t.moneda),
  check("gastos_positivo", sql`${t.monto} > 0`),
  check("gastos_pago_respaldado", sql`${t.estado} <> 'pagado' or (${t.pagadoFecha} is not null and ${t.pagadoReferencia} is not null)`),
  index().on(t.organizacionId, t.estado),
]);

/** Conversación interna de un registro. Cada comentario pertenece exactamente a uno. No se publica en el portal. */
export const comentarios = pgTable("comentarios", {
  id: id(),
  organizacionId: org(),
  clienteId: uuid().references(() => clientes.id),
  oportunidadId: uuid().references(() => oportunidades.id),
  proyectoId: uuid().references(() => proyectos.id),
  tareaId: uuid().references(() => tareas.id),
  entregableId: uuid().references(() => entregables.id),
  cuotaId: uuid().references(() => cuotas.id),
  gastoId: uuid().references(() => gastos.id),
  texto: text().notNull(),
  autorId: uuid().notNull().references(() => usuarios.id),
  creadoEn: creado(),
}, (t) => [
  check("comentarios_un_registro", sql`num_nonnulls(${t.clienteId}, ${t.oportunidadId}, ${t.proyectoId}, ${t.tareaId}, ${t.entregableId}, ${t.cuotaId}, ${t.gastoId}) = 1`),
  index().on(t.clienteId), index().on(t.oportunidadId), index().on(t.proyectoId), index().on(t.tareaId), index().on(t.entregableId), index().on(t.cuotaId), index().on(t.gastoId),
]);

/* ---------- Columnas propias de los tableros ---------- */
export const columnasPropias = pgTable("columnas_propias", {
  id: id(),
  organizacionId: org(),
  /** A qué registros pertenece. La columna aparece en todos los tableros de ese tipo. */
  registro: text().$type<RegistroColumna>().notNull(),
  tipo: text().$type<TipoColumna>().notNull(),
  titulo: text().notNull(),
  posicion: integer().notNull(),
  /** Solo en números: unidad que se muestra (m², %) y si se suma al pie. */
  sufijo: text(),
  suma: boolean().notNull().default(false),
  archivadaEn: momento(),
  creadoEn: creado(),
  actualizadoEn: actualizado(),
}, (t) => [
  enLista("columnas_propias_registro", t.registro, REGISTROS_COLUMNA), enLista("columnas_propias_tipo", t.tipo, LISTA_TIPOS),
  check("columnas_propias_numericas", sql`${t.tipo} = 'numero' or (${t.sufijo} is null and not ${t.suma})`),
  uniqueIndex("columnas_propias_titulo_unico").on(t.organizacionId, t.registro, sql`lower(${t.titulo})`).where(sql`${t.archivadaEn} is null`),
  // Permite que cada valor quede atado a la organización, el registro y el tipo de su columna.
  unique("columnas_propias_identidad").on(t.id, t.organizacionId, t.registro, t.tipo),
]);
export const columnaOpciones = pgTable("columna_opciones", {
  id: id(),
  columnaId: uuid().notNull().references(() => columnasPropias.id),
  texto: text().notNull(),
  color: text().$type<ColorEtiqueta>().notNull(),
  posicion: integer().notNull(),
  archivadaEn: momento(),
}, (t) => [enLista("columna_opciones_color", t.color, COLORES_ETIQUETA), unique("columna_opciones_identidad").on(t.columnaId, t.id)]);
export const columnaValores = pgTable("columna_valores", {
  columnaId: uuid().notNull(),
  organizacionId: uuid().notNull(),
  registro: text().$type<RegistroColumna>().notNull(),
  tipo: text().$type<TipoColumna>().notNull(),
  clienteId: uuid().references(() => clientes.id),
  oportunidadId: uuid().references(() => oportunidades.id),
  proyectoId: uuid().references(() => proyectos.id),
  tareaId: uuid().references(() => tareas.id),
  entregableId: uuid().references(() => entregables.id),
  cuotaId: uuid().references(() => cuotas.id),
  gastoId: uuid().references(() => gastos.id),
  registroId: uuid().notNull().generatedAlwaysAs(sql`coalesce(cliente_id, oportunidad_id, proyecto_id, tarea_id, entregable_id, cuota_id, gasto_id)`),
  texto: text(),
  numero: numeric({ precision: 18, scale: 4 }),
  fecha: date({ mode: "string" }),
  opcionId: uuid(),
  usuarioId: uuid().references(() => usuarios.id),
  si: boolean(),
  actualizadoEn: actualizado(),
}, (t) => [
  primaryKey({ columns: [t.columnaId, t.registroId] }),
  foreignKey({ name: "columna_valores_columna", columns: [t.columnaId, t.organizacionId, t.registro, t.tipo], foreignColumns: [columnasPropias.id, columnasPropias.organizacionId, columnasPropias.registro, columnasPropias.tipo] }),
  foreignKey({ name: "columna_valores_opcion", columns: [t.columnaId, t.opcionId], foreignColumns: [columnaOpciones.columnaId, columnaOpciones.id] }),
  index().on(t.registroId),
  check("columna_valores_un_registro", sql`num_nonnulls(${t.clienteId}, ${t.oportunidadId}, ${t.proyectoId}, ${t.tareaId}, ${t.entregableId}, ${t.cuotaId}, ${t.gastoId}) = 1 and case ${t.registro} when 'cliente' then ${t.clienteId} when 'oportunidad' then ${t.oportunidadId} when 'proyecto' then ${t.proyectoId} when 'tarea' then ${t.tareaId} when 'entregable' then ${t.entregableId} when 'cuota' then ${t.cuotaId} when 'gasto' then ${t.gastoId} end is not null`),
  check("columna_valores_segun_tipo", sql`num_nonnulls(${t.texto}, ${t.numero}, ${t.fecha}, ${t.opcionId}, ${t.usuarioId}, ${t.si}) = 1 and case ${t.tipo} when 'texto' then ${t.texto} is not null when 'enlace' then ${t.texto} is not null when 'numero' then ${t.numero} is not null when 'fecha' then ${t.fecha} is not null when 'estado' then ${t.opcionId} is not null when 'persona' then ${t.usuarioId} is not null when 'si' then ${t.si} is true end`),
]);

/* ---------- Vistas guardadas de los tableros ---------- */
/** Solo dice cómo mirar un tablero: qué filas y columnas mostrar. Borrarla no pierde datos de la empresa. */
export const vistas = pgTable("vistas", {
  id: id(),
  organizacionId: org(),
  tablero: text().$type<IdTablero>().notNull(),
  nombre: text().notNull(),
  autorId: uuid().notNull().references(() => usuarios.id),
  equipo: boolean().notNull().default(false),
  contenido: jsonb().$type<ContenidoVista>().notNull(),
  /** Sube con cada cambio de contenido: quien guarda sobre una versión anterior recibe un conflicto. */
  version: integer().notNull().default(1),
  creadoEn: creado(),
  actualizadoEn: actualizado(),
}, (t) => [
  enLista("vistas_tablero", t.tablero, LISTA_TABLEROS),
  uniqueIndex("vistas_equipo_nombre").on(t.organizacionId, t.tablero, sql`lower(${t.nombre})`).where(sql`${t.equipo}`),
  uniqueIndex("vistas_personal_nombre").on(t.organizacionId, t.tablero, t.autorId, sql`lower(${t.nombre})`).where(sql`not ${t.equipo}`),
]);

/* ---------- Dirección, auditoría y procesos ---------- */
export const auditoria = pgTable("auditoria", {
  id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  organizacionId: org(),
  actorTipo: text().notNull(),
  actorId: text(),
  actorNombre: text().notNull(),
  accion: text().notNull(),
  entidad: text().notNull(),
  entidadId: text(),
  proyectoId: uuid(),
  resumen: text().notNull(),
  cambios: jsonb().$type<Record<string, unknown>>(),
  /** Permiso que hace falta para ver el evento. Por defecto el más restrictivo: lo que nadie clasificó no se muestra. */
  visibilidad: text().notNull().default("configuracion.administrar"),
  /** Permiso adicional para ver `cambios`, cuando el detalle es más sensible que el hecho. */
  visibilidadCambios: text(),
  /** Une el evento con la solicitud, el trabajo y los registros técnicos que lo produjeron. */
  correlacion: text(),
  operacion: text(),
  creadoEn: creado(),
}, (t) => [
  enLista("auditoria_actor", t.actorTipo, ["usuario", "servicio", "sistema", "cliente"]),
  index().on(t.organizacionId, t.creadoEn), index().on(t.proyectoId, t.creadoEn), index().on(t.entidad, t.entidadId), index().on(t.correlacion),
]);

export const propuestas = pgTable("propuestas", {
  id: id(),
  organizacionId: org(),
  tipo: text().notNull(),
  proyectoId: uuid().references(() => proyectos.id),
  datos: jsonb().$type<Record<string, unknown>>().notNull(),
  justificacion: text().notNull(),
  estado: text().notNull().default("pendiente"),
  actorTipo: text().notNull(),
  actorId: text(),
  actorNombre: text().notNull(),
  resueltaPor: uuid().references(() => usuarios.id),
  resueltaEn: momento(),
  resolucion: text(),
  creadoEn: creado(),
}, (t) => [index().on(t.organizacionId, t.estado), enLista("propuestas_estado", t.estado, ["pendiente", "aprobada", "rechazada"])]);

export const alertas = pgTable("alertas", {
  id: id(),
  organizacionId: org(),
  /** Identifica la condición: evita repetir la misma alerta en cada ejecución. */
  clave: text().notNull(),
  permiso: text().notNull(),
  gravedad: text().notNull(),
  mensaje: text().notNull(),
  enlace: text().notNull(),
  proyectoId: uuid().references(() => proyectos.id),
  resueltaEn: momento(),
  creadoEn: creado(),
}, (t) => [uniqueIndex("alertas_clave_abierta").on(t.organizacionId, t.clave).where(sql`${t.resueltaEn} is null`)]);

export const trabajos = pgTable("trabajos", {
  id: id(),
  tipo: text().notNull(),
  organizacionId: uuid().references(() => organizaciones.id),
  claveIdempotencia: text().notNull().unique(),
  datos: jsonb().$type<Record<string, unknown>>().notNull().default({}),
  estado: text().notNull().default("en_cola"),
  intentos: integer().notNull().default(0),
  maxIntentos: integer().notNull().default(5),
  ejecutarDesde: momento().notNull().defaultNow(),
  bloqueadoHasta: momento(),
  resultado: text(),
  ultimoError: text(),
  /** Correlación de la solicitud que lo encoló. */
  correlacion: text(),
  /** Veces que una persona lo devolvió a la cola. Tiene límite: después se escala. */
  reintentosManuales: integer().notNull().default(0),
  terminadoEn: momento(),
  creadoEn: creado(),
}, (t) => [index().on(t.estado, t.ejecutarDesde), index().on(t.correlacion), enLista("trabajos_estado", t.estado, ["en_cola", "ejecutando", "correcto", "revision_manual", "descartado"])]);

/** Un registro por intento. Si el proceso muere, el intento queda sin término y el siguiente lo marca como interrumpido. */
export const trabajoIntentos = pgTable("trabajo_intentos", {
  id: id(),
  trabajoId: uuid().notNull().references(() => trabajos.id, { onDelete: "cascade" }),
  numero: integer().notNull(),
  proceso: text().notNull(),
  version: text().notNull(),
  inicio: creado(),
  fin: momento(),
  resultado: text().notNull().default("en_curso"),
  codigoError: text(),
  error: text(),
}, (t) => [index().on(t.trabajoId, t.inicio), enLista("trabajo_intentos_resultado", t.resultado, ["en_curso", "correcto", "error", "interrumpido"])]);

export const idempotencia = pgTable("idempotencia", {
  organizacionId: org(),
  actor: text().notNull(),
  clave: text().notNull(),
  huella: text().notNull(),
  estadoHttp: integer().notNull(),
  respuesta: jsonb().notNull(),
  creadoEn: creado(),
}, (t) => [primaryKey({ columns: [t.organizacionId, t.actor, t.clave] })]);

/* ---------- Soporte técnico ---------- */
/** Fallo técnico agrupado por huella. No contiene datos de negocio: solo códigos, operación y mensaje saneado. */
export const incidentes = pgTable("incidentes", {
  id: id(),
  huella: text().notNull(),
  codigo: text().notNull(),
  operacion: text(),
  superficie: text().notNull(),
  dependencia: text(),
  mensaje: text().notNull(),
  /** Correlación de la ocurrencia más reciente. */
  correlacion: text().notNull(),
  organizacionId: uuid(),
  actorTipo: text(),
  version: text().notNull(),
  revision: text().notNull(),
  ambiente: text().notNull(),
  ocurrencias: integer().notNull().default(1),
  ultimoEn: momento().notNull().defaultNow(),
  resueltoEn: momento(),
  creadoEn: creado(),
}, (t) => [uniqueIndex("incidentes_huella_abierta").on(t.huella).where(sql`${t.resueltoEn} is null`), index().on(t.correlacion)]);

/** Latido de cada proceso, con sus métricas recientes. */
export const procesos = pgTable("procesos", {
  id: text().primaryKey(),
  tipo: text().notNull(),
  version: text().notNull(),
  revision: text().notNull(),
  ambiente: text().notNull(),
  iniciadoEn: momento().notNull(),
  latidoEn: momento().notNull().defaultNow(),
  detenidoEn: momento(),
  detalle: jsonb().$type<Record<string, unknown>>().notNull().default({}),
}, (t) => [index().on(t.tipo, t.latidoEn)]);

/** Lo escriben los guiones de respaldo y restauración, con su propio usuario de base de datos. */
export const respaldos = pgTable("respaldos", {
  id: id(),
  tipo: text().notNull(),
  correcto: boolean().notNull(),
  archivo: text(),
  bytes: bigint({ mode: "number" }),
  sha256: text(),
  /** Verdadero solo si la copia fuera del servidor terminó bien. */
  externo: boolean().notNull().default(false),
  detalle: text(),
  creadoEn: creado(),
}, (t) => [index().on(t.tipo, t.creadoEn), enLista("respaldos_tipo", t.tipo, ["respaldo", "restauracion"])]);

/** Pasos de cada despliegue, tal como los informa el proceso externo que actualiza el servidor. Solo se agregan. */
export const despliegueEventos = pgTable("despliegue_eventos", {
  id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  /** Une los pasos de un mismo intento. Sus primeros caracteres sirven como código de rastreo. */
  despliegue: uuid().notNull(),
  estado: text().$type<EstadoDespliegue>().notNull(),
  version: text().notNull(),
  revision: text().notNull(),
  digest: text(),
  versionAnterior: text(),
  origen: text().notNull(),
  /** Migraciones aplicadas en la base en ese momento. */
  esquema: integer(),
  respaldo: text(),
  detalle: text(),
  creadoEn: creado(),
}, (t) => [index().on(t.despliegue), enLista("despliegue_eventos_estado", t.estado, Object.keys(ESTADOS_DESPLIEGUE)), enLista("despliegue_eventos_origen", t.origen, ["manual", "automatica"])]);

/** Alertas de la plataforma. Las de negocio están en `alertas`. */
export const alertasTecnicas = pgTable("alertas_tecnicas", {
  id: id(),
  clave: text().notNull(),
  severidad: text().notNull(),
  mensaje: text().notNull(),
  /** Desde cuándo se observa la condición. Se abre recién al cumplirse el periodo de evaluación. */
  observadaEn: creado(),
  abiertaEn: momento(),
  avisadaEn: momento(),
  resueltaEn: momento(),
}, (t) => [uniqueIndex("alertas_tecnicas_vigente").on(t.clave).where(sql`${t.resueltaEn} is null`), enLista("alertas_tecnicas_severidad", t.severidad, ["critica", "alta", "media"])]);

/* ---------- Portal del cliente ---------- */
export const portalAccesos = pgTable("portal_accesos", {
  id: id(),
  organizacionId: org(),
  clienteId: uuid().notNull().references(() => clientes.id),
  nombre: text().notNull(),
  correo: text().notNull(),
  /** SHA-256 del token. El token solo se muestra una vez, al crear el acceso. */
  tokenHash: text().notNull().unique(),
  expiraEn: momento().notNull(),
  revocadoEn: momento(),
  ultimoUsoEn: momento(),
  creadoPor: uuid().references(() => usuarios.id),
  creadoEn: creado(),
}, (t) => [unique("portal_accesos_id_cliente").on(t.id, t.clienteId)]);

/** Las dos claves foráneas compuestas impiden autorizar un proyecto de otro cliente, incluso por error de código. */
export const portalAccesoProyectos = pgTable("portal_acceso_proyectos", {
  accesoId: uuid().notNull(),
  proyectoId: uuid().notNull(),
  clienteId: uuid().notNull(),
}, (t) => [
  primaryKey({ columns: [t.accesoId, t.proyectoId] }),
  foreignKey({ name: "portal_acceso_mismo_cliente", columns: [t.accesoId, t.clienteId], foreignColumns: [portalAccesos.id, portalAccesos.clienteId] }),
  foreignKey({ name: "portal_proyecto_mismo_cliente", columns: [t.proyectoId, t.clienteId], foreignColumns: [proyectos.id, proyectos.clienteId] }),
]);

export const portalSesiones = pgTable("portal_sesiones", {
  tokenHash: text().primaryKey(),
  accesoId: uuid().notNull().references(() => portalAccesos.id),
  expiraEn: momento().notNull(),
  creadoEn: creado(),
}, (t) => [index().on(t.accesoId)]);

export interface ContenidoPublicado {
  proyecto: { codigo: string; nombre: string };
  estado: string;
  resumen: string;
  avance: string | null;
  hitos: { nombre: string; fecha: string; cumplidoEn: string | null }[];
  entregables: { nombre: string; estado: string }[];
}
/** Copia inmutable de lo que una persona decidió publicar. El portal lee solo de aquí. */
export const publicaciones = pgTable("publicaciones", {
  id: id(),
  proyectoId: uuid().notNull().references(() => proyectos.id),
  version: integer().notNull(),
  contenido: jsonb().$type<ContenidoPublicado>().notNull(),
  publicadoPor: uuid().references(() => usuarios.id),
  publicadoEn: creado(),
  retiradaEn: momento(),
}, (t) => [unique("publicaciones_version").on(t.proyectoId, t.version)]);

export const publicacionDocumentos = pgTable("publicacion_documentos", {
  publicacionId: uuid().notNull().references(() => publicaciones.id),
  documentoVersionId: uuid().notNull().references(() => documentoVersiones.id),
  titulo: text().notNull(),
}, (t) => [primaryKey({ columns: [t.publicacionId, t.documentoVersionId] })]);

/* ---------- Migración ---------- */
export const referenciasExternas = pgTable("referencias_externas", {
  id: id(),
  organizacionId: org(),
  sistema: text().notNull(),
  tableroId: text().notNull().default(""),
  elementoId: text().notNull().default(""),
  entidad: text().notNull(),
  entidadId: uuid().notNull(),
  url: text(),
  creadoEn: creado(),
}, (t) => [unique("referencias_externas_origen").on(t.organizacionId, t.sistema, t.tableroId, t.elementoId), index().on(t.entidad, t.entidadId)]);

export const importaciones = pgTable("importaciones", {
  id: id(),
  organizacionId: org(),
  fuente: text().notNull(),
  archivo: text().notNull(),
  sha256: text().notNull(),
  totalFilas: integer().notNull(),
  excluidas: integer().notNull(),
  creadoPor: uuid().references(() => usuarios.id),
  creadoEn: creado(),
}, (t) => [unique("importaciones_archivo_unico").on(t.organizacionId, t.sha256)]);

/** Registros en revisión. No afectan al sistema hasta que una persona los concilia. */
export const importacionRegistros = pgTable("importacion_registros", {
  id: id(),
  importacionId: uuid().notNull().references(() => importaciones.id),
  tableroId: text().notNull().default(""),
  elementoId: text().notNull().default(""),
  codigo: text(),
  codigoNormalizado: text(),
  nombre: text().notNull(),
  estadoOrigen: text(),
  clienteOrigen: text(),
  original: jsonb().$type<Record<string, string>>().notNull(),
  estado: text().notNull().default("pendiente"),
  proyectoId: uuid().references(() => proyectos.id),
  nota: text(),
}, (t) => [index().on(t.importacionId), index().on(t.codigoNormalizado), enLista("importacion_registros_estado", t.estado, ["pendiente", "conciliado", "descartado"])]);
