import { and, desc, eq, lte, sql } from "drizzle-orm";
import { z } from "zod";
import { operacion } from "@/contratos/operacion";
import { bd, enTransaccion, restriccionViolada } from "@/datos/conexion";
import * as t from "@/datos/esquema";
import { calcularPresupuesto, estadoCuota, type EstadoCuota } from "@/dominio/cuotas";
import { aTexto, aUnidades, clpAUf, formatear, importe, netoDeParcial, repartirAcumulado, sumaCien, ufAClp, type Moneda } from "@/dominio/dinero";
import { ErrorConflicto, ErrorNegocio, ErrorNoEncontrado, ErrorValidacion } from "@/dominio/errores";
import { claves, etiqueta, exigirTransicion, GASTO } from "@/dominio/estados";
import { hoy } from "@/dominio/fechas";
import { type Actor, auditar, contiene, diferencias, exigir, exigirProyecto, filas, paginar, usuarioId, validar, validarParcial, zFecha, zFechaOpcional, zId, zIdOpcional, zImporte, zMoneda, zPuntos, zTexto, zTextoOpcional } from "./nucleo";

/* ---------- Cuotas ---------- */
interface FilaCuotaBd { id: string; numero: number; descripcion: string; porcentaje: string | null; moneda: Moneda; neto_pactado: string; impuesto_pactado: string; total_pactado: string; cobrado: string; fecha_prevista: string | null; anulada_en: Date | null; proyecto_id: string; codigo: string; proyecto: string; cliente: string; cliente_id: string }
export type FilaCuota = FilaCuotaBd & { estado: EstadoCuota; pendiente: string };
const completar = (q: FilaCuotaBd): FilaCuota => {
  const [total, cobrado] = [aUnidades(q.total_pactado), aUnidades(q.cobrado)];
  return { ...q, estado: estadoCuota({ total, cobrado, vence: q.fecha_prevista, anulada: !!q.anulada_en }, hoy()), pendiente: aTexto(q.anulada_en ? 0n : total - cobrado) };
};
const FILTRO_CUOTA: Record<string, (f: string) => ReturnType<typeof sql>> = {
  por_cobrar: () => sql`q.anulada_en is null and q.cobrado < q.total_pactado`,
  vencida: (f) => sql`q.anulada_en is null and q.cobrado < q.total_pactado and q.fecha_prevista < ${f}`,
  parcial: () => sql`q.anulada_en is null and q.cobrado > 0 and q.cobrado < q.total_pactado`,
  cobrada: () => sql`q.anulada_en is null and q.cobrado >= q.total_pactado`,
  prevista: (f) => sql`q.anulada_en is null and q.cobrado = 0 and (q.fecha_prevista is null or q.fecha_prevista >= ${f})`,
};
export async function listarCuotas(a: Actor, f: { q?: string; estado?: string; proyectoId?: string; moneda?: string; pagina?: number; porPagina?: number } = {}) {
  exigir(a, "finanzas.leer");
  const r = await paginar<FilaCuotaBd>(sql`
    select q.id, q.numero, q.descripcion, q.porcentaje, q.moneda, q.neto_pactado, q.impuesto_pactado, q.total_pactado, q.cobrado, q.fecha_prevista::text, q.anulada_en, p.id as proyecto_id, p.codigo, p.nombre as proyecto, c.nombre as cliente, c.id as cliente_id, count(*) over() as total_filas
    from cuotas_situacion q join proyectos p on p.id = q.proyecto_id join clientes c on c.id = p.cliente_id
    where q.organizacion_id = ${a.organizacionId} and ${f.proyectoId ? sql`p.id = ${f.proyectoId}` : sql`true`} and ${FILTRO_CUOTA[f.estado ?? ""]?.(hoy()) ?? sql`true`} and ${f.moneda ? sql`q.moneda = ${f.moneda}` : sql`true`}
      and (${contiene(sql`p.nombre || ' ' || p.codigo`, f.q)} or ${f.q ? contiene(sql`c.nombre`, f.q) : sql`false`})
    order by ${f.proyectoId ? sql`q.numero` : sql`q.fecha_prevista nulls last, p.codigo, q.numero`}`, f.pagina, f.porPagina);
  return { ...r, filas: r.filas.map(completar) };
}
export async function obtenerCuota(a: Actor, id: string): Promise<FilaCuota> {
  exigir(a, "finanzas.leer");
  const [q] = z.uuid().safeParse(id).success ? await filas<FilaCuotaBd>(sql`select q.id, q.numero, q.descripcion, q.porcentaje, q.moneda, q.neto_pactado, q.impuesto_pactado, q.total_pactado, q.cobrado, q.fecha_prevista::text, q.anulada_en, p.id as proyecto_id, p.codigo, p.nombre as proyecto, c.nombre as cliente, c.id as cliente_id
    from cuotas_situacion q join proyectos p on p.id = q.proyecto_id join clientes c on c.id = p.cliente_id where q.id = ${id} and q.organizacion_id = ${a.organizacionId}`) : [];
  if (!q) throw new ErrorNoEncontrado("La cuota");
  return completar(q);
}
export const reprogramarCuota = operacion("finanzas.reprogramarCuota", async (a: Actor, id: string, entrada: unknown) => {
  exigir(a, "finanzas.editar");
  const d = validar(z.object({ fechaPrevista: zFecha, motivo: zTexto(300) }), entrada);
  await enTransaccion(async () => {
    const q = await obtenerCuota(a, id);
    if (q.estado === "cobrada" || q.estado === "anulada") throw new ErrorNegocio(`La cuota está ${etiqueta(q.estado).toLowerCase()}: no se reprograma.`);
    await bd().update(t.cuotas).set({ fechaPrevista: d.fechaPrevista }).where(eq(t.cuotas.id, id));
    await auditar(a, { accion: "cuota.reprogramar", entidad: "cuota", entidadId: id, proyectoId: q.proyecto_id, resumen: `Reprogramó la cuota ${q.numero} de ${q.codigo}`, cambios: { fechaPrevista: { antes: q.fecha_prevista, despues: d.fechaPrevista }, motivo: d.motivo } });
  });
});

/** Una cuota pactada fuera de un presupuesto: un proyecto ingresado directamente o un adicional. Es una previsión, no dinero recibido. */
export const crearCuota = operacion("finanzas.crearCuota", async (a: Actor, entrada: unknown) => {
  exigir(a, "finanzas.editar");
  const d = validar(z.object({ proyectoId: zId, descripcion: zTexto(200), moneda: zMoneda, neto: zImporte, impuestoPuntos: zPuntos, fechaPrevista: zFechaOpcional }), entrada);
  await exigirProyecto(a, d.proyectoId);
  return enTransaccion(async () => {
    const [p] = await bd().select({ codigo: t.proyectos.codigo, estado: t.proyectos.estado }).from(t.proyectos).where(eq(t.proyectos.id, d.proyectoId)).for("update");
    if (p!.estado === "cancelado") throw new ErrorNegocio("El proyecto está cancelado: no admite cuotas nuevas.");
    const v = calcularPresupuesto(d.neto, d.impuestoPuntos, d.moneda);
    const [u] = await filas<{ n: number }>(sql`select coalesce(max(numero), 0)::int as n from cuotas where proyecto_id = ${d.proyectoId}`);
    const [q] = await bd().insert(t.cuotas).values({ organizacionId: a.organizacionId, proyectoId: d.proyectoId, numero: u!.n + 1, descripcion: d.descripcion, moneda: d.moneda, netoPactado: v.neto, impuestoPactado: v.impuesto, totalPactado: v.total, fechaPrevista: d.fechaPrevista }).returning();
    await auditar(a, { accion: "cuota.crear", entidad: "cuota", entidadId: q!.id, proyectoId: d.proyectoId, resumen: `Agregó la cuota ${q!.numero} a ${p!.codigo} por ${formatear(v.total, d.moneda)}` });
    return { id: q!.id, numero: q!.numero };
  });
});

/* ---------- Cobros ---------- */
const zCobro = z.object({
  fecha: zFecha, moneda: zMoneda, origen: zTexto(120), referencia: zTexto(120), documentoId: zIdOpcional,
  aplicaciones: z.array(z.object({ cuotaId: zId, monto: zImporte })).min(1).max(40),
  uf: z.object({ valor: zImporte, fecha: zFecha, fuente: zTexto(200) }).nullish(),
});
/**
 * Registra dinero recibido y lo aplica a una o más cuotas del mismo cliente.
 * Bloquea las cuotas: dos cobros simultáneos no pueden superar el saldo.
 */
export const registrarCobro = operacion("finanzas.registrarCobro", async (a: Actor, entrada: unknown) => {
  exigir(a, "finanzas.editar");
  const d = validar(zCobro, entrada);
  if (d.fecha > hoy()) throw new ErrorValidacion({ fecha: "Un cobro real no puede tener fecha futura." });
  if (new Set(d.aplicaciones.map((x) => x.cuotaId)).size !== d.aplicaciones.length) throw new ErrorValidacion({ aplicaciones: "Hay una cuota repetida." });
  return enTransaccion(async () => {
    const ids = d.aplicaciones.map((x) => x.cuotaId).sort();
    await bd().execute(sql`select id from cuotas where id in (${sql.join(ids.map((i) => sql`${i}::uuid`), sql`, `)}) order by id for update`);
    let total = 0n;
    let clienteId: string | undefined;
    const aplicadas: { cuota: FilaCuota; valores: Omit<typeof t.cobroAplicaciones.$inferInsert, "cobroId"> }[] = [];
    for (const x of d.aplicaciones) {
      const q = await obtenerCuota(a, x.cuotaId);
      if (q.estado === "anulada") throw new ErrorNegocio(`La cuota ${q.numero} de ${q.codigo} está anulada.`);
      if (clienteId && clienteId !== q.cliente_id) throw new ErrorNegocio("Un cobro solo puede aplicarse a cuotas del mismo cliente.");
      clienteId = q.cliente_id;
      const monto = importe(x.monto, d.moneda);
      const pendiente = aUnidades(q.pendiente);
      let descuenta = monto;
      let uf: { ufValor: string; ufFecha: string; ufFuente: string } | undefined;
      if (q.moneda !== d.moneda) {
        if (q.moneda !== "UF" || d.moneda !== "CLP") throw new ErrorNegocio(`Todavía no se puede aplicar un cobro en ${d.moneda} a una cuota en ${q.moneda}.`, "conversion_no_disponible");
        if (!d.uf) throw new ErrorValidacion({ "uf.valor": "Indica el valor de la UF usado y su fuente." });
        uf = { ufValor: d.uf.valor, ufFecha: d.uf.fecha, ufFuente: d.uf.fuente };
        // Si el monto en pesos equivale al saldo ya redondeado, la cuota queda saldada sin residuos de UF.
        descuenta = monto === ufAClp(pendiente, d.uf.valor) ? pendiente : clpAUf(monto, d.uf.valor);
      }
      if (descuenta <= 0n) throw new ErrorNegocio("El importe es demasiado pequeño para descontar de la cuota.");
      if (descuenta > pendiente) throw new ErrorValidacion({ monto: `Supera el saldo de la cuota ${q.numero}: quedan ${formatear(pendiente, q.moneda)}.` }, `El cobro supera el saldo pendiente de la cuota ${q.numero}.`);
      total += monto;
      aplicadas.push({ cuota: q, valores: { cuotaId: q.id, montoCobro: aTexto(monto), montoCuota: aTexto(descuenta), ...uf } });
    }
    if (d.documentoId) await exigirRespaldo(a, d.documentoId);
    const [c] = await bd().insert(t.cobros).values({ organizacionId: a.organizacionId, clienteId: clienteId!, fecha: d.fecha, moneda: d.moneda, monto: aTexto(total), origen: d.origen, referencia: d.referencia, documentoId: d.documentoId, registradoPor: usuarioId(a) }).returning();
    await bd().insert(t.cobroAplicaciones).values(aplicadas.map((x) => ({ ...x.valores, cobroId: c!.id })));
    for (const x of aplicadas) await auditar(a, { accion: "cobro.registrar", entidad: "cobro", entidadId: c!.id, proyectoId: x.cuota.proyecto_id, resumen: `Registró un cobro de ${formatear(x.valores.montoCobro, d.moneda)} en la cuota ${x.cuota.numero} de ${x.cuota.codigo}`, cambios: { fecha: d.fecha, referencia: d.referencia } });
    return c!;
  }).catch((e) => {
    if (restriccionViolada(e) === "cobros_referencia_unica") throw new ErrorConflicto("Ya hay un cobro de este cliente con el mismo origen y referencia.", { referencia: "Esta referencia ya fue registrada." });
    throw e;
  });
});
async function exigirRespaldo(a: Actor, documentoId: string) {
  const [doc] = await bd().select().from(t.documentos).where(and(eq(t.documentos.id, documentoId), eq(t.documentos.organizacionId, a.organizacionId), eq(t.documentos.ambito, "finanzas")));
  if (!doc) throw new ErrorValidacion({ documentoId: "Elige un respaldo financiero de este proyecto." });
}
export const vincularRespaldo = operacion("finanzas.vincularRespaldo", async (a: Actor, cobroId: string, documentoId: string) => {
  exigir(a, "finanzas.editar");
  await exigirRespaldo(a, validar(zId, documentoId));
  await enTransaccion(async () => {
    const [c] = await bd().update(t.cobros).set({ documentoId }).where(and(eq(t.cobros.id, cobroId), eq(t.cobros.organizacionId, a.organizacionId))).returning();
    if (!c) throw new ErrorNoEncontrado("El cobro");
    await auditar(a, { accion: "cobro.respaldar", entidad: "cobro", entidadId: cobroId, resumen: `Vinculó el respaldo del cobro ${c.referencia}` });
  });
});
export const anularCobro = operacion("finanzas.anularCobro", async (a: Actor, id: string, entrada: unknown) => {
  exigir(a, "finanzas.editar");
  const { motivo } = validar(z.object({ motivo: zTexto(500) }), entrada);
  await enTransaccion(async () => {
    const [c] = await bd().select().from(t.cobros).where(and(eq(t.cobros.id, id), eq(t.cobros.organizacionId, a.organizacionId))).for("update");
    if (!c) throw new ErrorNoEncontrado("El cobro");
    if (c.anuladoEn) throw new ErrorNegocio("El cobro ya estaba anulado.");
    const [l] = await filas<{ proyecto_id: string }>(sql`select l.proyecto_id from liquidaciones l join cobro_aplicaciones a on a.id = l.aplicacion_id where a.cobro_id = ${id} limit 1`);
    if (l) throw new ErrorNegocio("El cobro ya fue distribuido entre participantes. Su reversa requiere revisión manual.", "cobro_distribuido");
    await bd().update(t.cobros).set({ anuladoEn: new Date(), anuladoMotivo: motivo }).where(eq(t.cobros.id, id));
    // Un cobro puede pagar cuotas de varios proyectos: la anulación queda en la historia de cada uno.
    const tocados = await filas<{ proyecto_id: string }>(sql`select distinct q.proyecto_id from cobro_aplicaciones a join cuotas q on q.id = a.cuota_id where a.cobro_id = ${id}`);
    for (const p of tocados) await auditar(a, { accion: "cobro.anular", entidad: "cobro", entidadId: id, proyectoId: p.proyecto_id, resumen: `Anuló el cobro ${c.referencia} de ${formatear(c.monto, c.moneda as Moneda)}`, cambios: { motivo } });
  });
});
export interface FilaCobro { id: string; aplicacion_id: string; fecha: string; moneda: Moneda; monto: string; monto_cuota: string; cuota_moneda: Moneda; origen: string; referencia: string; documento_id: string | null; anulado: boolean; anulado_motivo: string | null; cliente: string; proyecto_id: string; codigo: string; cuota: number; liquidacion_id: string | null; uf_valor: string | null; uf_fuente: string | null }
export async function listarCobros(a: Actor, f: { q?: string; proyectoId?: string; situacion?: string; desde?: string; hasta?: string; pagina?: number; porPagina?: number } = {}) {
  exigir(a, "finanzas.leer");
  const situacion = f.situacion === "por_distribuir" ? sql`c.anulado_en is null and l.id is null` : f.situacion === "sin_respaldo" ? sql`c.anulado_en is null and c.documento_id is null` : f.situacion === "anulados" ? sql`c.anulado_en is not null` : sql`true`;
  return paginar<FilaCobro>(sql`
    select c.id, ap.id as aplicacion_id, c.fecha::text, c.moneda, ap.monto_cobro as monto, ap.monto_cuota, q.moneda as cuota_moneda, c.origen, c.referencia, c.documento_id, c.anulado_en is not null as anulado, c.anulado_motivo, cl.nombre as cliente, p.id as proyecto_id, p.codigo, q.numero as cuota, l.id as liquidacion_id, ap.uf_valor, ap.uf_fuente, count(*) over() as total_filas
    from cobros c join cobro_aplicaciones ap on ap.cobro_id = c.id join cuotas q on q.id = ap.cuota_id join proyectos p on p.id = q.proyecto_id join clientes cl on cl.id = c.cliente_id left join liquidaciones l on l.aplicacion_id = ap.id
    where c.organizacion_id = ${a.organizacionId} and ${f.proyectoId ? sql`p.id = ${f.proyectoId}` : sql`true`} and ${situacion} and ${f.desde ? sql`c.fecha >= ${f.desde}` : sql`true`} and ${f.hasta ? sql`c.fecha <= ${f.hasta}` : sql`true`}
      and (${contiene(sql`p.nombre || ' ' || p.codigo || ' ' || c.referencia`, f.q)} or ${f.q ? contiene(sql`cl.nombre`, f.q) : sql`false`})
    order by c.fecha desc, c.creado_en desc, ap.id`, f.pagina, f.porPagina);
}

/* ---------- Acuerdos y liquidaciones ---------- */
export const listarParticipantes = async (a: Actor) => { exigir(a, "finanzas.leer"); return bd().select().from(t.participantes).where(and(eq(t.participantes.organizacionId, a.organizacionId), sql`${t.participantes.archivadoEn} is null`)).orderBy(t.participantes.nombre); };
export const crearParticipante = operacion("finanzas.crearParticipante", async (a: Actor, entrada: unknown) => {
  exigir(a, "finanzas.editar");
  const d = validar(z.object({ nombre: zTexto(120), tipo: z.enum(["persona", "empresa"]) }), entrada);
  return enTransaccion(async () => {
    const [p] = await bd().insert(t.participantes).values({ ...d, organizacionId: a.organizacionId }).returning();
    await auditar(a, { accion: "participante.crear", entidad: "participante", entidadId: p!.id, resumen: `Agregó al participante ${d.nombre}` });
    return p!;
  }).catch((e) => { if (restriccionViolada(e) === "participantes_nombre_unico") throw new ErrorConflicto("Ya existe un participante con ese nombre.", { nombre: "Ya existe." }); throw e; });
});
/** Nueva versión del acuerdo de reparto. Las anteriores se conservan y siguen rigiendo los cobros de su período. */
export const crearAcuerdo = operacion("finanzas.crearAcuerdo", async (a: Actor, proyectoId: string, entrada: unknown) => {
  exigir(a, "finanzas.editar");
  const p = await exigirProyecto(a, proyectoId);
  const d = validar(z.object({ vigenteDesde: zFecha, notas: zTextoOpcional(500), partes: z.array(z.object({ participanteId: zId, porcentaje: zPuntos })).min(1, "Agrega al menos un participante.").max(30) }), entrada);
  if (!sumaCien(d.partes.map((x) => x.porcentaje))) throw new ErrorValidacion({ partes: "La distribución debe sumar exactamente 100 %. Si la empresa retiene una parte, agrégala como participante." });
  if (new Set(d.partes.map((x) => x.participanteId)).size !== d.partes.length) throw new ErrorValidacion({ partes: "Hay un participante repetido." });
  await enTransaccion(async () => {
    await bd().execute(sql`select 1 from proyectos where id = ${proyectoId} for update`);
    const conocidos = new Set((await listarParticipantes(a)).map((x) => x.id));
    if (d.partes.some((x) => !conocidos.has(x.participanteId))) throw new ErrorValidacion({ partes: "Hay un participante desconocido." });
    const [ultimo] = await bd().select().from(t.acuerdos).where(eq(t.acuerdos.proyectoId, proyectoId)).orderBy(desc(t.acuerdos.version)).limit(1);
    if (ultimo && d.vigenteDesde <= ultimo.vigenteDesde) throw new ErrorValidacion({ vigenteDesde: "Debe comenzar después del acuerdo vigente, para no alterar el historial." });
    const [ac] = await bd().insert(t.acuerdos).values({ proyectoId, version: (ultimo?.version ?? 0) + 1, vigenteDesde: d.vigenteDesde, notas: d.notas, creadoPor: usuarioId(a) }).returning();
    await bd().insert(t.acuerdoPartes).values(d.partes.map((x) => ({ ...x, acuerdoId: ac!.id })));
    await auditar(a, { accion: "acuerdo.crear", entidad: "acuerdo", entidadId: ac!.id, proyectoId, resumen: `Definió la versión ${ac!.version} del reparto de ${p.codigo}`, cambios: { vigenteDesde: d.vigenteDesde, partes: d.partes } });
  });
});
export async function acuerdosDe(a: Actor, proyectoId: string) {
  exigir(a, "finanzas.leer");
  await exigirProyecto(a, proyectoId);
  return filas<{ id: string; version: number; vigente_desde: string; vigente_hasta: string | null; notas: string | null; partes: { participante: string; porcentaje: string }[] }>(sql`
    select ac.id, ac.version, ac.vigente_desde::text, (lead(ac.vigente_desde) over (order by ac.version) - 1)::text as vigente_hasta, ac.notas,
      (select json_agg(json_build_object('participante', p.nombre, 'porcentaje', ap.porcentaje::text) order by ap.porcentaje desc, p.nombre) from acuerdo_partes ap join participantes p on p.id = ap.participante_id where ap.acuerdo_id = ac.id) as partes
    from acuerdos ac where ac.proyecto_id = ${proyectoId} order by ac.version desc`);
}
/**
 * Reparte el NETO de un cobro real según el acuerdo vigente en la fecha del cobro. Una sola vez por cobro aplicado.
 * El neto y cada parte se calculan sobre lo acumulado de la cuota: los parciales suman exactamente lo pactado, en cualquier orden.
 */
export const distribuirCobro = operacion("finanzas.distribuirCobro", async (a: Actor, aplicacionId: string) => {
  exigir(a, "finanzas.editar");
  return enTransaccion(async () => {
    const [x] = z.uuid().safeParse(aplicacionId).success ? await filas<{ cobro_id: string; moneda: Moneda; fecha: string; anulado: boolean; monto_cobro: string; cuota_id: string; proyecto_id: string; neto: string; total: string; codigo: string }>(sql`
      select c.id as cobro_id, c.moneda, c.fecha::text, c.anulado_en is not null as anulado, ap.monto_cobro, q.id as cuota_id, q.proyecto_id, q.neto_pactado as neto, q.total_pactado as total, p.codigo
      from cobro_aplicaciones ap join cobros c on c.id = ap.cobro_id join cuotas q on q.id = ap.cuota_id join proyectos p on p.id = q.proyecto_id where ap.id = ${aplicacionId} and c.organizacion_id = ${a.organizacionId} for update of c, q`) : [];
    if (!x) throw new ErrorNoEncontrado("El cobro");
    if (x.anulado) throw new ErrorNegocio("El cobro está anulado: no se distribuye.");
    const [existente] = await bd().select().from(t.liquidaciones).where(eq(t.liquidaciones.aplicacionId, aplicacionId));
    if (existente) return { id: existente.id, yaExistia: true };
    const [ac] = await bd().select().from(t.acuerdos).where(and(eq(t.acuerdos.proyectoId, x.proyecto_id), lte(t.acuerdos.vigenteDesde, x.fecha))).orderBy(desc(t.acuerdos.vigenteDesde)).limit(1);
    if (!ac) throw new ErrorNegocio(`${x.codigo} no tiene un acuerdo de reparto vigente al ${x.fecha}. Defínelo en las finanzas del proyecto.`, "sin_acuerdo");
    const partes = await bd().select().from(t.acuerdoPartes).where(eq(t.acuerdoPartes.acuerdoId, ac.id)).orderBy(desc(t.acuerdoPartes.porcentaje), t.acuerdoPartes.participanteId);
    // La cuota está bloqueada: dos distribuciones simultáneas de la misma cuota se calculan una después de la otra.
    const [previo] = await filas<{ cobrado: string; neto: string }>(sql`select coalesce(sum(ap.monto_cobro), 0)::numeric(18,4) as cobrado, coalesce(sum(l.base_neta), 0)::numeric(18,4) as neto from liquidaciones l join cobro_aplicaciones ap on ap.id = l.aplicacion_id where ap.cuota_id = ${x.cuota_id} and l.moneda = ${x.moneda}`);
    const yaRepartido = new Map((await filas<{ id: string; monto: string }>(sql`select lp.participante_id as id, sum(lp.monto_correspondiente)::numeric(18,4) as monto from liquidacion_partes lp join liquidaciones l on l.id = lp.liquidacion_id join cobro_aplicaciones ap on ap.id = l.aplicacion_id
      where ap.cuota_id = ${x.cuota_id} and l.moneda = ${x.moneda} and l.acuerdo_id = ${ac.id} group by lp.participante_id`)).map((r) => [r.id, aUnidades(r.monto)]));
    const base = netoDeParcial({ monto: aUnidades(x.monto_cobro), cobradoPrevio: aUnidades(previo!.cobrado), netoPrevio: aUnidades(previo!.neto), netoPactado: aUnidades(x.neto), totalPactado: aUnidades(x.total) }, x.moneda);
    const montos = repartirAcumulado(base, partes.map((p) => p.porcentaje), partes.map((p) => yaRepartido.get(p.participanteId) ?? 0n), x.moneda);
    const [l] = await bd().insert(t.liquidaciones).values({ organizacionId: a.organizacionId, proyectoId: x.proyecto_id, aplicacionId, acuerdoId: ac.id, moneda: x.moneda, baseNeta: aTexto(base), creadoPor: usuarioId(a) }).returning();
    await bd().insert(t.liquidacionPartes).values(partes.map((p, i) => ({ liquidacionId: l!.id, participanteId: p.participanteId, porcentaje: p.porcentaje, montoCorrespondiente: aTexto(montos[i]!) })));
    await auditar(a, { accion: "liquidacion.crear", entidad: "liquidacion", entidadId: l!.id, proyectoId: x.proyecto_id, resumen: `Distribuyó ${formatear(base, x.moneda)} netos de ${x.codigo}`, cambios: { acuerdo: ac.version } });
    return { id: l!.id, yaExistia: false };
  });
});
export const pagarParticipante = operacion("finanzas.pagarParticipante", async (a: Actor, parteId: string, entrada: unknown) => {
  exigir(a, "finanzas.liquidar");
  const d = validar(z.object({ fecha: zFecha, monto: zImporte, referencia: zTexto(120) }), entrada);
  if (d.fecha > hoy()) throw new ErrorValidacion({ fecha: "Un pago realizado no puede tener fecha futura." });
  await enTransaccion(async () => {
    await bd().execute(sql`select 1 from liquidacion_partes where id = ${validar(zId, parteId)} for update`);
    const [x] = await filas<{ moneda: Moneda; corresponde: string; pagado: string; participante: string; proyecto_id: string }>(sql`
      select l.moneda, pa.monto_correspondiente as corresponde, coalesce((select sum(monto) from liquidacion_pagos where parte_id = pa.id), 0)::numeric(18,4) as pagado, p.nombre as participante, l.proyecto_id
      from liquidacion_partes pa join liquidaciones l on l.id = pa.liquidacion_id join participantes p on p.id = pa.participante_id where pa.id = ${parteId} and l.organizacion_id = ${a.organizacionId}`);
    if (!x) throw new ErrorNoEncontrado("La liquidación");
    const monto = importe(d.monto, x.moneda);
    const saldo = aUnidades(x.corresponde) - aUnidades(x.pagado);
    if (monto > saldo) throw new ErrorValidacion({ monto: `Quedan ${formatear(saldo, x.moneda)} por liquidar.` }, "El pago supera lo que falta por liquidar.");
    await bd().insert(t.liquidacionPagos).values({ parteId, fecha: d.fecha, monto: aTexto(monto), referencia: d.referencia, registradoPor: usuarioId(a) });
    await auditar(a, { accion: "liquidacion.pagar", entidad: "liquidacion", entidadId: parteId, proyectoId: x.proyecto_id, resumen: `Liquidó ${formatear(monto, x.moneda)} a ${x.participante}`, cambios: { fecha: d.fecha, referencia: d.referencia } });
  }).catch((e) => { if (restriccionViolada(e) === "liquidacion_pagos_referencia") throw new ErrorConflicto("Esa referencia ya fue registrada para este participante.", { referencia: "Ya registrada." }); throw e; });
});
export interface FilaParte { id: string; liquidacion_id: string; participante_id: string; participante: string; pendiente: string; porcentaje: string; corresponde: string; liquidado: string; moneda: Moneda; base_neta: string; proyecto_id: string; codigo: string; cuota: number; fecha_cobro: string; acuerdo: number }
export async function listarLiquidaciones(a: Actor, f: { proyectoId?: string; participanteId?: string; pendientes?: boolean; pagina?: number; porPagina?: number } = {}) {
  exigir(a, "finanzas.leer");
  return paginar<FilaParte>(sql`
    select *, (x.corresponde - x.liquidado)::numeric(18,4) as pendiente, count(*) over() as total_filas from (select pa.id, l.id as liquidacion_id, p.id as participante_id, p.nombre as participante, pa.porcentaje, pa.monto_correspondiente as corresponde, coalesce((select sum(monto) from liquidacion_pagos where parte_id = pa.id), 0)::numeric(18,4) as liquidado,
      l.moneda, l.base_neta, pr.id as proyecto_id, pr.codigo, q.numero as cuota, c.fecha::text as fecha_cobro, ac.version as acuerdo
    from liquidacion_partes pa join liquidaciones l on l.id = pa.liquidacion_id join participantes p on p.id = pa.participante_id join proyectos pr on pr.id = l.proyecto_id join cobro_aplicaciones ap on ap.id = l.aplicacion_id join cuotas q on q.id = ap.cuota_id join cobros c on c.id = ap.cobro_id join acuerdos ac on ac.id = l.acuerdo_id
    where l.organizacion_id = ${a.organizacionId} and ${f.proyectoId ? sql`pr.id = ${f.proyectoId}` : sql`true`} and ${f.participanteId ? sql`p.id = ${f.participanteId}` : sql`true`}) x
    where ${f.pendientes ? sql`x.liquidado < x.corresponde` : sql`true`} order by x.fecha_cobro desc, x.codigo, x.cuota, x.corresponde desc, x.id`, f.pagina, f.porPagina);
}

/* ---------- Gastos y caja ---------- */
export const crearGasto = operacion("finanzas.crearGasto", async (a: Actor, entrada: unknown) => {
  exigir(a, "finanzas.editar");
  const d = validar(z.object({ tipo: z.enum(["proyecto", "fijo", "rendicion"]), concepto: zTexto(200), proyectoId: zIdOpcional, participanteId: zIdOpcional, moneda: zMoneda, monto: zImporte, fecha: zFecha, vence: zFechaOpcional }), entrada);
  if (d.tipo === "proyecto" && !d.proyectoId) throw new ErrorValidacion({ proyectoId: "Indica a qué proyecto corresponde." });
  if (d.tipo === "rendicion" && !d.participanteId) throw new ErrorValidacion({ participanteId: "Indica a quién se reembolsa." });
  if (d.proyectoId) await exigirProyecto(a, d.proyectoId);
  if (d.participanteId && !(await listarParticipantes(a)).some((p) => p.id === d.participanteId)) throw new ErrorValidacion({ participanteId: "Participante desconocido." });
  await enTransaccion(async () => {
    const monto = aTexto(importe(d.monto, d.moneda));
    const [g] = await bd().insert(t.gastos).values({ ...d, monto, organizacionId: a.organizacionId, creadoPor: usuarioId(a) }).returning();
    await auditar(a, { accion: "gasto.crear", entidad: "gasto", entidadId: g!.id, proyectoId: d.proyectoId, resumen: `Registró el gasto "${d.concepto}" por ${formatear(monto, d.moneda)}` });
  });
});
export async function leerGasto(a: Actor, id: string) {
  exigir(a, "finanzas.leer");
  const [g] = z.uuid().safeParse(id).success ? await bd().select().from(t.gastos).where(and(eq(t.gastos.id, id), eq(t.gastos.organizacionId, a.organizacionId))) : [];
  if (!g) throw new ErrorNoEncontrado("El gasto");
  return g;
}
/** Solo la descripción y el vencimiento, y mientras no esté pagado ni rechazado. El importe no se corrige: se rechaza y se registra otro. */
export const actualizarGasto = operacion("finanzas.actualizarGasto", async (a: Actor, id: string, entrada: unknown) => {
  exigir(a, "finanzas.editar");
  const d = validarParcial(z.object({ concepto: zTexto(200), vence: zFechaOpcional }), entrada);
  await enTransaccion(async () => {
    const [g] = await bd().select().from(t.gastos).where(and(eq(t.gastos.id, validar(zId, id)), eq(t.gastos.organizacionId, a.organizacionId))).for("update");
    if (!g) throw new ErrorNoEncontrado("El gasto");
    if (g.estado === "pagado" || g.estado === "rechazado") throw new ErrorNegocio(`El gasto está ${etiqueta(g.estado).toLowerCase()}: ya no se modifica.`);
    await bd().update(t.gastos).set(d).where(eq(t.gastos.id, id));
    await auditar(a, { accion: "gasto.actualizar", entidad: "gasto", entidadId: id, proyectoId: g.proyectoId, resumen: `Actualizó el gasto "${d.concepto ?? g.concepto}"`, cambios: diferencias(g, d) });
  });
});
export const cambiarEstadoGasto = operacion("finanzas.cambiarEstadoGasto", async (a: Actor, id: string, entrada: unknown) => {
  exigir(a, "finanzas.editar");
  const d = validar(z.object({ estado: z.enum(claves(GASTO)), fecha: zFechaOpcional, referencia: zTextoOpcional(120) }), entrada);
  await enTransaccion(async () => {
    const [g] = await bd().select().from(t.gastos).where(and(eq(t.gastos.id, validar(zId, id)), eq(t.gastos.organizacionId, a.organizacionId))).for("update");
    if (!g) throw new ErrorNoEncontrado("El gasto");
    exigirTransicion("gasto", g.estado, d.estado);
    if (d.estado === "pagado") {
      if (!d.fecha || !d.referencia) throw new ErrorValidacion({ ...(d.fecha ? {} : { fecha: "Indica la fecha de pago." }), ...(d.referencia ? {} : { referencia: "Indica el comprobante." }) });
      if (d.fecha > hoy()) throw new ErrorValidacion({ fecha: "Un pago realizado no puede tener fecha futura." });
    }
    await bd().update(t.gastos).set({ estado: d.estado, ...(d.estado === "pagado" ? { pagadoFecha: d.fecha, pagadoReferencia: d.referencia } : {}) }).where(eq(t.gastos.id, id));
    await auditar(a, { accion: "gasto.estado", entidad: "gasto", entidadId: id, proyectoId: g.proyectoId, resumen: `Pasó "${g.concepto}" a ${etiqueta(d.estado)}`, cambios: { estado: { antes: g.estado, despues: d.estado } } });
  });
});
export async function listarGastos(a: Actor, f: { q?: string; tipo?: string; estado?: string; pagina?: number; porPagina?: number } = {}) {
  exigir(a, "finanzas.leer");
  return paginar<{ id: string; tipo: string; concepto: string; codigo: string | null; proyecto_id: string | null; participante: string | null; moneda: Moneda; monto: string; fecha: string; vence: string | null; estado: string; pagado_fecha: string | null; pagado_referencia: string | null }>(sql`
    select g.id, g.tipo, g.concepto, p.codigo, g.proyecto_id, pa.nombre as participante, g.moneda, g.monto, g.fecha::text, g.vence::text, g.estado, g.pagado_fecha::text, g.pagado_referencia, count(*) over() as total_filas
    from gastos g left join proyectos p on p.id = g.proyecto_id left join participantes pa on pa.id = g.participante_id where g.organizacion_id = ${a.organizacionId}
      and ${f.tipo ? sql`g.tipo = ${f.tipo}` : sql`true`} and ${f.estado ? sql`g.estado = ${f.estado}` : sql`true`} and ${contiene(sql`g.concepto`, f.q)} order by g.fecha desc, g.id`, f.pagina, f.porPagina);
}
export async function flujoCaja(a: Actor, f: { desde: string; hasta: string; origen?: string; pagina?: number; porPagina?: number }) {
  exigir(a, "finanzas.leer");
  const donde = sql`fc.organizacion_id = ${a.organizacionId} and fc.fecha between ${f.desde} and ${f.hasta} and ${f.origen ? sql`fc.origen = ${f.origen}` : sql`true`}`;
  const movimientos = await paginar<{ origen: string; id: string; fecha: string; moneda: Moneda; importe: string; detalle: string; referencia: string; codigo: string | null; proyecto_id: string | null }>(sql`
    select fc.origen, fc.id, fc.fecha::text, fc.moneda, fc.importe, fc.detalle, fc.referencia, p.codigo, fc.proyecto_id, count(*) over() as total_filas from flujo_caja fc left join proyectos p on p.id = fc.proyecto_id where ${donde} order by fc.fecha desc, fc.id`, f.pagina, f.porPagina);
  const totales = await filas<{ moneda: Moneda; ingresos: string; egresos: string; neto: string }>(sql`
    select fc.moneda, coalesce(sum(importe) filter (where importe > 0), 0)::numeric(18,4) as ingresos, coalesce(sum(-importe) filter (where importe < 0), 0)::numeric(18,4) as egresos, sum(importe)::numeric(18,4) as neto from flujo_caja fc where ${donde} group by fc.moneda order by fc.moneda`);
  return { movimientos, totales };
}

/* ---------- Resumen por proyecto ---------- */
/** Seis importes distintos, por moneda y sin convertir. No informa rentabilidad: los costos registrados no son completos. */
export async function resumenProyecto(a: Actor, proyectoId: string) {
  exigir(a, "finanzas.leer");
  const p = await exigirProyecto(a, proyectoId);
  const [presupuesto] = p.presupuestoId ? await bd().select({ moneda: t.presupuestos.moneda, neto: t.presupuestos.neto, impuesto: t.presupuestos.impuesto, total: t.presupuestos.total, version: t.presupuestos.version, id: t.presupuestos.id }).from(t.presupuestos).where(eq(t.presupuestos.id, p.presupuestoId)) : [];
  const cuotas = await filas<{ moneda: Moneda; pactado: string; cobrado: string; pendiente: string }>(sql`
    select moneda, sum(total_pactado)::numeric(18,4) as pactado, sum(cobrado)::numeric(18,4) as cobrado, sum(total_pactado - cobrado)::numeric(18,4) as pendiente from cuotas_situacion where proyecto_id = ${p.id} and anulada_en is null group by moneda order by moneda`);
  const reparto = await filas<{ moneda: Moneda; corresponde: string; liquidado: string }>(sql`
    select l.moneda, sum(pa.monto_correspondiente)::numeric(18,4) as corresponde, coalesce(sum(pg.pagado), 0)::numeric(18,4) as liquidado from liquidaciones l join liquidacion_partes pa on pa.liquidacion_id = l.id
      left join lateral (select sum(monto) as pagado from liquidacion_pagos where parte_id = pa.id) pg on true where l.proyecto_id = ${p.id} group by l.moneda order by l.moneda`);
  const gastos = await filas<{ moneda: Moneda; pagado: string; pendiente: string }>(sql`
    select moneda, coalesce(sum(monto) filter (where estado = 'pagado'), 0)::numeric(18,4) as pagado, coalesce(sum(monto) filter (where estado in ('pendiente','aprobado')), 0)::numeric(18,4) as pendiente from gastos where proyecto_id = ${p.id} and estado <> 'rechazado' group by moneda order by moneda`);
  return { presupuesto: presupuesto ? { ...presupuesto, moneda: presupuesto.moneda as Moneda } : null, cuotas, reparto, gastos };
}
