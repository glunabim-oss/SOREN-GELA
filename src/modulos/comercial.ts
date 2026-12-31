import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { operacion } from "@/contratos/operacion";
import { bd, enTransaccion, restriccionViolada } from "@/datos/conexion";
import * as t from "@/datos/esquema";
import { calcularPresupuesto, planificarCuotas } from "@/dominio/cuotas";
import { sumaCien, type Moneda } from "@/dominio/dinero";
import { ErrorConflicto, ErrorNegocio, ErrorNoEncontrado, ErrorValidacion } from "@/dominio/errores";
import { claves, etiqueta, exigirTransicion, OPORTUNIDAD, type EstadoOportunidad } from "@/dominio/estados";
import { hoy } from "@/dominio/fechas";
import { TIPOS_PROYECTO } from "@/dominio/codigos";
import { type Actor, auditar, contiene, diferencias, exigir, exigirUsuarioDeOrg, filas, paginar, usuarioId, validar, validarParcial, zFechaOpcional, zId, zIdOpcional, zImporte, zMoneda, zPuntos, zTexto, zTextoOpcional } from "./nucleo";

/* ---------- Clientes ---------- */
const zCliente = z.object({
  nombre: zTexto(160), razonSocial: zTextoOpcional(200), rut: zTextoOpcional(20).transform((v) => v?.replaceAll(".", "").toUpperCase() ?? null),
  giro: zTextoOpcional(200), direccion: zTextoOpcional(300), notas: zTextoOpcional(), estado: z.enum(["activo", "inactivo", "bloqueado"]).default("activo"),
});
const rutRepetido = (e: unknown) => {
  if (restriccionViolada(e) === "clientes_rut_unico") throw new ErrorConflicto("Ya existe un cliente con ese RUT.", { rut: "Ya existe un cliente con ese RUT." });
  throw e;
};
export async function obtenerCliente(a: Actor, id: string) {
  exigir(a, "comercial.leer");
  const [c] = z.uuid().safeParse(id).success ? await bd().select().from(t.clientes).where(and(eq(t.clientes.id, id), eq(t.clientes.organizacionId, a.organizacionId))) : [];
  if (!c) throw new ErrorNoEncontrado("El cliente");
  return c;
}
export const crearCliente = operacion("comercial.crearCliente", async (a: Actor, entrada: unknown) => {
  exigir(a, "comercial.editar");
  const d = validar(zCliente, entrada);
  return enTransaccion(async () => {
    const [c] = await bd().insert(t.clientes).values({ ...d, organizacionId: a.organizacionId }).returning();
    await auditar(a, { accion: "cliente.crear", entidad: "cliente", entidadId: c!.id, resumen: `Creó el cliente ${d.nombre}` });
    return c!;
  }).catch(rutRepetido);
});
/** Con `parcial`, cambia solo los campos recibidos (edición por celda). Lo mismo vale en los demás `actualizar`. */
export const actualizarCliente = operacion("comercial.actualizarCliente", async (a: Actor, id: string, entrada: unknown, parcial = false) => {
  exigir(a, "comercial.editar");
  const antes = await obtenerCliente(a, id);
  const d = parcial ? validarParcial(zCliente, entrada) : validar(zCliente, entrada);
  await enTransaccion(async () => {
    await bd().update(t.clientes).set(d).where(eq(t.clientes.id, id));
    await auditar(a, { accion: "cliente.actualizar", entidad: "cliente", entidadId: id, resumen: `Actualizó el cliente ${d.nombre ?? antes.nombre}`, cambios: diferencias(antes, d) });
  }).catch(rutRepetido);
});
export async function listarClientes(a: Actor, f: { q?: string; estado?: string; orden?: string; pagina?: number; porPagina?: number } = {}) {
  exigir(a, "comercial.leer");
  const orden = f.orden === "recientes" ? sql`c.creado_en desc` : sql`c.nombre`;
  return paginar<{ id: string; nombre: string; rut: string | null; razon_social: string | null; giro: string | null; estado: string; oportunidades: number; proyectos: number; contacto: string | null }>(sql`
    select c.id, c.nombre, c.rut, c.razon_social, c.giro, c.estado, count(*) over() as total_filas,
      (select count(*)::int from oportunidades o where o.cliente_id = c.id and o.estado not in ('ganada','perdida')) as oportunidades,
      (select count(*)::int from proyectos p where p.cliente_id = c.id) as proyectos,
      (select ct.nombre from contactos ct where ct.cliente_id = c.id and ct.archivado_en is null order by ct.creado_en limit 1) as contacto
    from clientes c where c.organizacion_id = ${a.organizacionId} and ${f.estado ? sql`c.estado = ${f.estado}` : sql`true`}
      and (${contiene(sql`c.nombre`, f.q)} or ${f.q ? contiene(sql`coalesce(c.rut,'')`, f.q) : sql`false`})
    order by ${orden}, c.id`, f.pagina, f.porPagina);
}
export const opcionesClientes = (a: Actor) => filas<{ id: string; nombre: string }>(sql`select id, nombre from clientes where organizacion_id = ${a.organizacionId} and estado = 'activo' order by nombre`);

export const crearContacto = operacion("comercial.crearContacto", async (a: Actor, entrada: unknown) => {
  exigir(a, "comercial.editar");
  const d = validar(z.object({ clienteId: zId, nombre: zTexto(120), cargo: zTextoOpcional(120), correo: z.union([z.email("Indica un correo válido."), z.literal("")]).optional().transform((v) => v || null), telefono: zTextoOpcional(40) }), entrada);
  const c = await obtenerCliente(a, d.clienteId);
  await enTransaccion(async () => {
    await bd().insert(t.contactos).values(d);
    await auditar(a, { accion: "contacto.crear", entidad: "cliente", entidadId: c.id, resumen: `Agregó a ${d.nombre} como contacto de ${c.nombre}` });
  });
});
export async function contactosDe(a: Actor, clienteId: string) {
  await obtenerCliente(a, clienteId);
  return bd().select().from(t.contactos).where(and(eq(t.contactos.clienteId, clienteId), sql`${t.contactos.archivadoEn} is null`)).orderBy(t.contactos.nombre);
}

/* ---------- Oportunidades ---------- */
const zOportunidad = z.object({
  clienteId: zId, nombre: zTexto(200), tipo: z.enum(TIPOS_PROYECTO).default("proyecto"), esLicitacion: z.boolean().default(false),
  responsableId: zIdOpcional, origen: zTextoOpcional(120), alcance: zTextoOpcional(), cierreEstimado: zFechaOpcional,
});
export async function obtenerOportunidad(a: Actor, id: string, bloquear = false) {
  exigir(a, "comercial.leer");
  if (!z.uuid().safeParse(id).success) throw new ErrorNoEncontrado("La oportunidad");
  const q = bd().select().from(t.oportunidades).where(and(eq(t.oportunidades.id, id), eq(t.oportunidades.organizacionId, a.organizacionId)));
  const [o] = bloquear ? await q.for("update") : await q;
  if (!o) throw new ErrorNoEncontrado("La oportunidad");
  return o;
}
export const crearOportunidad = operacion("comercial.crearOportunidad", async (a: Actor, entrada: unknown) => {
  exigir(a, "comercial.editar");
  const d = validar(zOportunidad, entrada);
  const c = await obtenerCliente(a, d.clienteId);
  if (c.estado === "bloqueado") throw new ErrorNegocio("El cliente está bloqueado. Reactívalo antes de abrir una oportunidad.");
  await exigirUsuarioDeOrg(a, d.responsableId);
  return enTransaccion(async () => {
    const [o] = await bd().insert(t.oportunidades).values({ ...d, organizacionId: a.organizacionId }).returning();
    await auditar(a, { accion: "oportunidad.crear", entidad: "oportunidad", entidadId: o!.id, resumen: `Creó la oportunidad ${d.nombre}` });
    return o!;
  });
});
export const actualizarOportunidad = operacion("comercial.actualizarOportunidad", async (a: Actor, id: string, entrada: unknown, parcial = false) => {
  exigir(a, "comercial.editar");
  const antes = await obtenerOportunidad(a, id);
  if (antes.estado === "ganada") throw new ErrorNegocio("La oportunidad ya fue adjudicada: los cambios se hacen en el proyecto.");
  const esquema = zOportunidad.omit({ clienteId: true });
  const d = parcial ? validarParcial(esquema, entrada) : validar(esquema, entrada);
  await exigirUsuarioDeOrg(a, d.responsableId);
  await enTransaccion(async () => {
    await bd().update(t.oportunidades).set(d).where(eq(t.oportunidades.id, id));
    await auditar(a, { accion: "oportunidad.actualizar", entidad: "oportunidad", entidadId: id, resumen: `Actualizó la oportunidad ${d.nombre ?? antes.nombre}`, cambios: diferencias(antes, d) });
  });
});
/** Mueve la oportunidad y deja registro. "ganada" no pasa por aquí: requiere adjudicación. */
export const cambiarEstadoOportunidad = operacion("comercial.cambiarEstadoOportunidad", async (a: Actor, id: string, entrada: unknown) => {
  exigir(a, "comercial.editar");
  const d = validar(z.object({ estado: z.enum(claves(OPORTUNIDAD)), motivoPerdida: zTextoOpcional(500) }), entrada);
  await enTransaccion(async () => {
    const o = await obtenerOportunidad(a, id, true);
    if (d.estado === "ganada") throw new ErrorNegocio("Una oportunidad se gana al adjudicar su presupuesto aprobado.");
    exigirTransicion("oportunidad", o.estado, d.estado);
    if (d.estado === "perdida" && !d.motivoPerdida) throw new ErrorValidacion({ motivoPerdida: "Indica por qué se perdió." });
    await moverOportunidad(a, o, d.estado, d.motivoPerdida);
  });
});
async function moverOportunidad(a: Actor, o: typeof t.oportunidades.$inferSelect, estado: EstadoOportunidad, motivo?: string | null) {
  const cerrada = estado === "perdida" || estado === "ganada";
  await bd().update(t.oportunidades).set({ estado, motivoPerdida: estado === "perdida" ? motivo : null, cerradaEn: cerrada ? new Date() : null }).where(eq(t.oportunidades.id, o.id));
  await auditar(a, { accion: "oportunidad.estado", entidad: "oportunidad", entidadId: o.id, resumen: `Movió ${o.nombre} a ${etiqueta(estado)}`, cambios: { estado: { antes: o.estado, despues: estado }, ...(motivo ? { motivo } : {}) } });
}
export interface FilaOportunidad { id: string; nombre: string; cliente: string; cliente_id: string; estado: string; tipo: string; es_licitacion: boolean; responsable_id: string | null; responsable: string | null; origen: string | null; motivo_perdida: string | null; cierre_estimado: string | null; moneda: Moneda | null; neto: string | null; version: number | null }
export async function listarOportunidades(a: Actor, f: { q?: string; estado?: string; tipo?: string; clienteId?: string; licitacion?: boolean; orden?: string; pagina?: number; porPagina?: number } = {}) {
  exigir(a, "comercial.leer");
  const orden = f.orden === "cierre" ? sql`o.cierre_estimado nulls last` : f.orden === "nombre" ? sql`o.nombre` : sql`o.creado_en desc`;
  return paginar<FilaOportunidad>(sql`
    select o.id, o.nombre, c.nombre as cliente, c.id as cliente_id, o.estado, o.tipo, o.es_licitacion, o.responsable_id, u.nombre as responsable, o.origen, o.motivo_perdida, o.cierre_estimado::text, pr.moneda, pr.neto, pr.version, count(*) over() as total_filas
    from oportunidades o join clientes c on c.id = o.cliente_id left join usuarios u on u.id = o.responsable_id
    left join lateral (select moneda, neto, version from presupuestos where oportunidad_id = o.id order by (estado = 'aprobado') desc, version desc limit 1) pr on true
    where o.organizacion_id = ${a.organizacionId}
      and ${f.estado === "abiertas" ? sql`o.estado not in ('ganada','perdida')` : f.estado ? sql`o.estado = ${f.estado}` : sql`true`}
      and ${f.tipo ? sql`o.tipo = ${f.tipo}` : sql`true`} and ${f.clienteId ? sql`o.cliente_id = ${f.clienteId}` : sql`true`} and ${f.licitacion ? sql`o.es_licitacion` : sql`true`}
      and (${contiene(sql`o.nombre`, f.q)} or ${f.q ? contiene(sql`c.nombre`, f.q) : sql`false`})
    order by ${orden}, o.id`, f.pagina, f.porPagina);
}
export const registrarSeguimiento = operacion("comercial.registrarSeguimiento", async (a: Actor, entrada: unknown) => {
  exigir(a, "comercial.editar");
  const d = validar(z.object({ oportunidadId: zId, detalle: zTexto(2000), proximaAccion: zTextoOpcional(300), proximaFecha: zFechaOpcional }), entrada);
  const o = await obtenerOportunidad(a, d.oportunidadId);
  await enTransaccion(async () => {
    await bd().insert(t.seguimientos).values({ ...d, autorId: usuarioId(a) });
    await auditar(a, { accion: "oportunidad.seguimiento", entidad: "oportunidad", entidadId: o.id, resumen: `Registró un seguimiento en ${o.nombre}` });
  });
});
export async function seguimientosDe(a: Actor, oportunidadId: string) {
  await obtenerOportunidad(a, oportunidadId);
  return filas<{ id: string; detalle: string; proxima_accion: string | null; proxima_fecha: string | null; autor: string | null; creado_en: string }>(sql`
    select s.id, s.detalle, s.proxima_accion, s.proxima_fecha::text, u.nombre as autor, s.creado_en from seguimientos s left join usuarios u on u.id = s.autor_id where s.oportunidad_id = ${oportunidadId} order by s.creado_en desc`);
}

/* ---------- Presupuestos ---------- */
const zHitos = z.array(z.object({ descripcion: zTexto(200), porcentaje: zPuntos, diasPlazo: z.coerce.number().int().min(0).max(3650).nullish().transform((v) => v ?? null) })).min(1, "Agrega al menos una cuota.").max(40);
const zPresupuesto = z.object({ moneda: zMoneda, neto: zImporte, impuestoPuntos: z.string().trim().regex(/^\d{1,2}(\.\d{1,4})?$/, "Indica un porcentaje entre 0 y 99."), vigenteHasta: zFechaOpcional, condiciones: zTextoOpcional(), hitos: zHitos });

function prepararPresupuesto(entrada: unknown) {
  const { hitos, ...d } = validar(zPresupuesto, entrada);
  if (!sumaCien(hitos.map((h) => h.porcentaje))) throw new ErrorValidacion({ hitos: "Las cuotas deben sumar exactamente 100 %." });
  return { hitos, valores: { ...d, ...calcularPresupuesto(d.neto, d.impuestoPuntos, d.moneda) } };
}
const guardarHitos = (presupuestoId: string, hitos: z.output<typeof zHitos>) => bd().insert(t.presupuestoHitos).values(hitos.map((h, i) => ({ ...h, presupuestoId, numero: i + 1 })));

export async function obtenerPresupuesto(a: Actor, id: string, bloquear = false) {
  exigir(a, "comercial.leer");
  if (!z.uuid().safeParse(id).success) throw new ErrorNoEncontrado("El presupuesto");
  const q = bd().select().from(t.presupuestos).where(and(eq(t.presupuestos.id, id), eq(t.presupuestos.organizacionId, a.organizacionId)));
  const [p] = bloquear ? await q.for("update") : await q;
  if (!p) throw new ErrorNoEncontrado("El presupuesto");
  return { ...p, moneda: p.moneda as Moneda };
}
export async function hitosDePresupuesto(p: { id: string; neto: string; impuesto: string; moneda: Moneda }) {
  const hitos = await bd().select().from(t.presupuestoHitos).where(eq(t.presupuestoHitos.presupuestoId, p.id)).orderBy(t.presupuestoHitos.numero);
  return planificarCuotas(p, hitos).map((c, i) => ({ ...c, diasPlazo: hitos[i]!.diasPlazo }));
}
export async function presupuestosDe(a: Actor, oportunidadId: string) {
  await obtenerOportunidad(a, oportunidadId);
  return (await bd().select().from(t.presupuestos).where(eq(t.presupuestos.oportunidadId, oportunidadId)).orderBy(desc(t.presupuestos.version))).map((p) => ({ ...p, moneda: p.moneda as Moneda }));
}
export const crearPresupuesto = operacion("comercial.crearPresupuesto", async (a: Actor, oportunidadId: string, entrada: unknown) => {
  exigir(a, "comercial.editar");
  const { hitos, valores } = prepararPresupuesto(entrada);
  return enTransaccion(async () => {
    const o = await obtenerOportunidad(a, oportunidadId, true);
    if (o.estado === "ganada" || o.estado === "perdida") throw new ErrorNegocio("La oportunidad está cerrada: no admite presupuestos nuevos.");
    const anteriores = await bd().select().from(t.presupuestos).where(eq(t.presupuestos.oportunidadId, o.id));
    if (anteriores.some((p) => p.estado === "aprobado")) throw new ErrorNegocio("Ya existe un presupuesto aprobado para esta oportunidad.");
    if (anteriores.some((p) => p.estado === "borrador")) throw new ErrorNegocio("Ya hay un borrador en curso. Edítalo en vez de crear otra versión.");
    const version = Math.max(0, ...anteriores.map((p) => p.version)) + 1;
    const [p] = await bd().insert(t.presupuestos).values({ ...valores, organizacionId: a.organizacionId, oportunidadId: o.id, version }).returning();
    await guardarHitos(p!.id, hitos);
    if (o.estado === "nueva") await moverOportunidad(a, o, "en_estudio");
    await auditar(a, { accion: "presupuesto.crear", entidad: "presupuesto", entidadId: p!.id, resumen: `Creó el presupuesto v${version} de ${o.nombre}`, cambios: { moneda: valores.moneda, neto: valores.neto, total: valores.total } });
    return p!;
  });
});
export const actualizarPresupuesto = operacion("comercial.actualizarPresupuesto", async (a: Actor, id: string, entrada: unknown) => {
  exigir(a, "comercial.editar");
  const { hitos, valores } = prepararPresupuesto(entrada);
  await enTransaccion(async () => {
    const p = await obtenerPresupuesto(a, id, true);
    if (p.estado !== "borrador") throw new ErrorNegocio("Solo se editan borradores. Crea una versión nueva para cambiar un presupuesto enviado.");
    await bd().update(t.presupuestos).set(valores).where(eq(t.presupuestos.id, id));
    await bd().delete(t.presupuestoHitos).where(eq(t.presupuestoHitos.presupuestoId, id));
    await guardarHitos(id, hitos);
    await auditar(a, { accion: "presupuesto.actualizar", entidad: "presupuesto", entidadId: id, resumen: `Actualizó el borrador v${p.version}`, cambios: diferencias(p, valores) });
  });
});
export const enviarPresupuesto = operacion("comercial.enviarPresupuesto", async (a: Actor, id: string) => {
  exigir(a, "comercial.editar");
  await enTransaccion(async () => {
    const p = await obtenerPresupuesto(a, id);
    const o = await obtenerOportunidad(a, p.oportunidadId, true);
    exigirTransicion("presupuesto", (await obtenerPresupuesto(a, id, true)).estado, "enviado");
    await bd().update(t.presupuestos).set({ estado: "reemplazado" }).where(and(eq(t.presupuestos.oportunidadId, o.id), eq(t.presupuestos.estado, "enviado")));
    await bd().update(t.presupuestos).set({ estado: "enviado" }).where(eq(t.presupuestos.id, id));
    if (o.estado === "en_estudio" || o.estado === "nueva") await moverOportunidad(a, o, "propuesta_enviada");
    await auditar(a, { accion: "presupuesto.enviar", entidad: "presupuesto", entidadId: id, resumen: `Marcó como enviado el presupuesto v${p.version} de ${o.nombre}` });
  });
});
export const rechazarPresupuesto = operacion("comercial.rechazarPresupuesto", async (a: Actor, id: string, entrada: unknown) => {
  exigir(a, "comercial.editar");
  const { motivo } = validar(z.object({ motivo: zTexto(500) }), entrada);
  await enTransaccion(async () => {
    const p = await obtenerPresupuesto(a, id, true);
    exigirTransicion("presupuesto", p.estado, "rechazado");
    await bd().update(t.presupuestos).set({ estado: "rechazado" }).where(eq(t.presupuestos.id, id));
    await auditar(a, { accion: "presupuesto.rechazar", entidad: "presupuesto", entidadId: id, resumen: `Registró el rechazo del presupuesto v${p.version}`, cambios: { motivo } });
  });
});
/** Aprobar exige el documento aceptado por el cliente. Los importes quedan inmutables (también en la base). */
export const aprobarPresupuesto = operacion("comercial.aprobarPresupuesto", async (a: Actor, id: string, entrada: unknown) => {
  exigir(a, "comercial.aprobar");
  const d = validar(z.object({ documentoVersionId: zId, aceptarVencido: z.boolean().default(false) }), entrada);
  await enTransaccion(async () => {
    const previo = await obtenerPresupuesto(a, id);
    const o = await obtenerOportunidad(a, previo.oportunidadId, true);
    const p = await obtenerPresupuesto(a, id, true);
    exigirTransicion("presupuesto", p.estado, "aprobado");
    if (o.estado === "ganada" || o.estado === "perdida") throw new ErrorNegocio("La oportunidad ya está cerrada.");
    if (p.vigenteHasta && p.vigenteHasta < hoy() && !d.aceptarVencido) throw new ErrorNegocio("El presupuesto está vencido. Confirma que el cliente acepta igualmente sus condiciones.", "presupuesto_vencido");
    const [doc] = await filas(sql`select 1 from documento_versiones v join documentos d on d.id = v.documento_id where v.id = ${d.documentoVersionId} and d.organizacion_id = ${a.organizacionId} and d.oportunidad_id = ${o.id}`);
    if (!doc) throw new ErrorValidacion({ documentoVersionId: "Elige un documento de esta oportunidad." });
    await bd().update(t.presupuestos).set({ estado: "aprobado", documentoVersionId: d.documentoVersionId, aprobadoEn: new Date(), aprobadoPor: usuarioId(a) }).where(eq(t.presupuestos.id, id));
    if (o.estado !== "pre_cierre") await moverOportunidad(a, o, "pre_cierre");
    await auditar(a, { accion: "presupuesto.aprobar", entidad: "presupuesto", entidadId: id, resumen: `Aprobó el presupuesto v${p.version} de ${o.nombre}`, cambios: { moneda: p.moneda, total: p.total } });
  });
});
export { moverOportunidad };
/** Impuesto con que parte un presupuesto nuevo, en puntos porcentuales. */
export async function impuestoPredeterminado(a: Actor) {
  exigir(a, "comercial.leer");
  const [o] = await bd().select({ p: t.organizaciones.impuestoPuntos }).from(t.organizaciones).where(eq(t.organizaciones.id, a.organizacionId));
  return o!.p;
}
