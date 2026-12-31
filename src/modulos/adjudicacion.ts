import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { operacion } from "@/contratos/operacion";
import { bd, enTransaccion, restriccionViolada } from "@/datos/conexion";
import * as t from "@/datos/esquema";
import { formarCodigo, limpiarCodigo, normalizarCodigo, TIPOS_PROYECTO, type TipoProyecto } from "@/dominio/codigos";
import { ErrorConflicto, ErrorNegocio, ErrorNoEncontrado } from "@/dominio/errores";
import { hoy, sumarDias } from "@/dominio/fechas";
import { hitosDePresupuesto, moverOportunidad, obtenerOportunidad, obtenerPresupuesto } from "./comercial";
import { encolar } from "./trabajos";
import { type Actor, auditar, exigir, exigirProyecto, exigirUsuarioDeOrg, filas, validar, zFecha, zFechaOpcional, zId, zIdOpcional, zTexto, zTextoOpcional } from "./nucleo";

/** Quién usa ya un código, comparado en su forma normalizada. */
export async function buscarCodigo(organizacionId: string, codigo: string) {
  const [p] = await bd().select({ id: t.proyectos.id, codigo: t.proyectos.codigo, nombre: t.proyectos.nombre }).from(t.proyectos)
    .where(and(eq(t.proyectos.organizacionId, organizacionId), eq(t.proyectos.codigoNormalizado, normalizarCodigo(codigo))));
  return p;
}
export async function exigirCodigoLibre(organizacionId: string, codigo: string) {
  const usado = await buscarCodigo(organizacionId, codigo);
  if (usado) throw new ErrorConflicto(`El código ${limpiarCodigo(codigo)} ya identifica al proyecto "${usado.nombre}". Usa otro código: cada proyecto tiene uno propio.`, { codigo: `En uso por ${usado.codigo} · ${usado.nombre}` });
}
/** Siguiente código libre de la serie. El correlativo queda bloqueado hasta el fin de la transacción. */
export async function reservarCodigo(organizacionId: string, tipo: TipoProyecto): Promise<string> {
  for (;;) {
    const [r] = await bd().insert(t.correlativos).values({ organizacionId, serie: tipo, ultimo: 1 })
      .onConflictDoUpdate({ target: [t.correlativos.organizacionId, t.correlativos.serie], set: { ultimo: sql`${t.correlativos.ultimo} + 1` } }).returning();
    const codigo = formarCodigo(tipo, r!.ultimo);
    if (!(await buscarCodigo(organizacionId, codigo))) return codigo;
  }
}

const zAdjudicar = z.object({
  codigo: zTextoOpcional(30), nombre: zTexto(200), tipo: z.enum(TIPOS_PROYECTO), plantillaVersionId: zIdOpcional, responsableId: zIdOpcional,
  inicio: zFecha.default(() => hoy()), alcance: zTextoOpcional(),
});

/**
 * Convierte un presupuesto aprobado en proyecto, plan de trabajo y cuotas previstas.
 *
 * Idempotente: bloquea la oportunidad y, si ya tiene proyecto, lo devuelve sin crear nada.
 * Las restricciones únicas (oportunidad, código, número de cuota) lo respaldan en la base.
 */
export const adjudicar = operacion("adjudicacion.adjudicar", async (a: Actor, presupuestoId: string, entrada: unknown): Promise<{ proyectoId: string; codigo: string; yaExistia: boolean }> => {
  exigir(a, "comercial.adjudicar");
  const d = validar(zAdjudicar, entrada);
  const previo = await obtenerPresupuesto(a, presupuestoId);
  return enTransaccion(async () => {
    const o = await obtenerOportunidad(a, previo.oportunidadId, true);
    const [existente] = await bd().select().from(t.proyectos).where(eq(t.proyectos.oportunidadId, o.id));
    if (existente) return { proyectoId: existente.id, codigo: existente.codigo, yaExistia: true };

    const p = await obtenerPresupuesto(a, presupuestoId, true);
    if (p.estado !== "aprobado") throw new ErrorNegocio("Solo se adjudica un presupuesto aprobado.");
    if (o.estado !== "pre_cierre") throw new ErrorNegocio("La oportunidad debe estar en pre-cierre para adjudicarla.");
    await exigirUsuarioDeOrg(a, d.responsableId);
    if (d.codigo) await exigirCodigoLibre(a.organizacionId, d.codigo);
    const codigo = d.codigo ? limpiarCodigo(d.codigo) : await reservarCodigo(a.organizacionId, d.tipo);

    const [proyecto] = await bd().insert(t.proyectos).values({
      organizacionId: a.organizacionId, codigo, codigoNormalizado: normalizarCodigo(codigo), nombre: d.nombre, tipo: d.tipo, clienteId: o.clienteId,
      oportunidadId: o.id, presupuestoId: p.id, responsableId: d.responsableId, inicio: d.inicio, alcance: d.alcance ?? o.alcance,
    }).returning();
    const proyectoId = proyecto!.id;
    if (d.plantillaVersionId) await aplicarPlantilla(a, proyectoId, d.plantillaVersionId, d.inicio);
    if (d.responsableId) await bd().insert(t.proyectoMiembros).values({ proyectoId, usuarioId: d.responsableId, funcion: "Responsable" });

    const cuotas = await hitosDePresupuesto(p);
    await bd().insert(t.cuotas).values(cuotas.map((c) => ({
      organizacionId: a.organizacionId, proyectoId, presupuestoId: p.id, numero: c.numero, descripcion: c.descripcion, porcentaje: c.porcentaje, moneda: p.moneda,
      netoPactado: c.neto, impuestoPactado: c.impuesto, totalPactado: c.total, fechaPrevista: c.diasPlazo === null ? null : sumarDias(d.inicio, c.diasPlazo),
    })));
    await moverOportunidad(a, o, "ganada");
    await auditar(a, { accion: "proyecto.adjudicar", entidad: "proyecto", entidadId: proyectoId, proyectoId, resumen: `Adjudicó ${o.nombre} como ${codigo}`, visibilidadCambios: "comercial.leer", cambios: { presupuestoId: p.id, moneda: p.moneda, total: p.total, cuotasPrevistas: cuotas.length } });
    await encolar({ tipo: "alertas.evaluar", organizacionId: a.organizacionId, clave: `alertas:adjudicacion:${proyectoId}` });
    return { proyectoId, codigo, yaExistia: false };
  }).catch((e) => {
    if (restriccionViolada(e) === "proyectos_codigo_unico") throw new ErrorConflicto("Ese código acaba de ser asignado a otro proyecto. Elige otro.", { codigo: "Código en uso." });
    throw e;
  });
});

export async function aplicarPlantilla(a: Actor, proyectoId: string, versionId: string, inicio: string) {
  const [v] = await filas<{ contenido: t.FasePlantilla[] }>(sql`select v.contenido from plantilla_versiones v join plantillas p on p.id = v.plantilla_id where v.id = ${versionId} and p.organizacion_id = ${a.organizacionId}`);
  if (!v) throw new ErrorNoEncontrado("La plantilla");
  let orden = 0;
  let dia = 0;
  let primera: string | undefined;
  for (const [i, f] of v.contenido.entries()) {
    const [fase] = await bd().insert(t.proyectoFases).values({ proyectoId, orden: i + 1, nombre: f.nombre }).returning();
    primera ??= fase!.id;
    for (const tarea of f.tareas) {
      const inicioTarea = sumarDias(inicio, dia);
      dia += tarea.dias ?? 0;
      const base = { organizacionId: a.organizacionId, proyectoId, faseId: fase!.id };
      const [creada] = await bd().insert(t.tareas).values({ ...base, orden: orden++, titulo: tarea.titulo, inicio: tarea.dias ? inicioTarea : null, vence: tarea.dias ? sumarDias(inicio, dia) : null }).returning();
      if (tarea.subtareas?.length) await bd().insert(t.tareas).values(tarea.subtareas.map((titulo) => ({ ...base, orden: orden++, titulo, padreId: creada!.id })));
      if (tarea.entregable) await bd().insert(t.entregables).values({ proyectoId, nombre: tarea.titulo, vence: tarea.dias ? sumarDias(inicio, dia) : null });
    }
  }
  await bd().update(t.proyectos).set({ plantillaVersionId: versionId, faseActualId: primera, terminoPrevisto: dia ? sumarDias(inicio, dia) : null }).where(eq(t.proyectos.id, proyectoId));
}

const zProyectoDirecto = z.object({
  clienteId: zId, codigo: zTextoOpcional(30), nombre: zTexto(200), tipo: z.enum(TIPOS_PROYECTO), plantillaVersionId: zIdOpcional, responsableId: zIdOpcional,
  inicio: zFecha.default(() => hoy()), terminoPrevisto: zFechaOpcional, alcance: zTextoOpcional(),
}).refine((d) => !d.terminoPrevisto || d.terminoPrevisto >= d.inicio, { path: ["terminoPrevisto"], message: "El término no puede ser anterior al inicio." });

/**
 * Ingresa un proyecto que no viene de un presupuesto de SOREN: ya estaba en marcha, o se acordó por otra vía.
 * No crea cuotas: lo pactado se registra aparte, en Finanzas, por quien tiene ese permiso.
 */
export const crearProyecto = operacion("adjudicacion.crearProyecto", async (a: Actor, entrada: unknown): Promise<{ proyectoId: string; codigo: string }> => {
  exigir(a, "proyectos.editar");
  const d = validar(zProyectoDirecto, entrada);
  return enTransaccion(async () => {
    const [cliente] = await bd().select({ id: t.clientes.id }).from(t.clientes).where(and(eq(t.clientes.id, d.clienteId), eq(t.clientes.organizacionId, a.organizacionId)));
    if (!cliente) throw new ErrorNoEncontrado("El cliente");
    await exigirUsuarioDeOrg(a, d.responsableId);
    if (d.codigo) await exigirCodigoLibre(a.organizacionId, d.codigo);
    const codigo = d.codigo ? limpiarCodigo(d.codigo) : await reservarCodigo(a.organizacionId, d.tipo);
    const [p] = await bd().insert(t.proyectos).values({ organizacionId: a.organizacionId, codigo, codigoNormalizado: normalizarCodigo(codigo), nombre: d.nombre, tipo: d.tipo, clienteId: cliente.id, responsableId: d.responsableId, inicio: d.inicio, alcance: d.alcance }).returning();
    const proyectoId = p!.id;
    if (d.plantillaVersionId) await aplicarPlantilla(a, proyectoId, d.plantillaVersionId, d.inicio);
    if (d.terminoPrevisto) await bd().update(t.proyectos).set({ terminoPrevisto: d.terminoPrevisto }).where(eq(t.proyectos.id, proyectoId));
    if (d.responsableId) await bd().insert(t.proyectoMiembros).values({ proyectoId, usuarioId: d.responsableId, funcion: "Responsable" });
    await auditar(a, { accion: "proyecto.crear", entidad: "proyecto", entidadId: proyectoId, proyectoId, resumen: `Ingresó directamente el proyecto ${codigo} · ${d.nombre}` });
    await encolar({ tipo: "alertas.evaluar", organizacionId: a.organizacionId, clave: `alertas:proyecto:${proyectoId}` });
    return { proyectoId, codigo };
  }).catch((e) => {
    if (restriccionViolada(e) === "proyectos_codigo_unico") throw new ErrorConflicto("Ese código acaba de ser asignado a otro proyecto. Elige otro.", { codigo: "Código en uso." });
    throw e;
  });
});
/** Clientes que se pueden elegir al ingresar un proyecto. Solo el nombre: la ficha exige el permiso de Comercial. */
export async function clientesParaProyecto(a: Actor) {
  exigir(a, "proyectos.editar");
  return bd().select({ id: t.clientes.id, nombre: t.clientes.nombre }).from(t.clientes).where(and(eq(t.clientes.organizacionId, a.organizacionId), eq(t.clientes.estado, "activo"))).orderBy(t.clientes.nombre);
}

/** Da un plan completo a un proyecto que nació sin plantilla (adjudicado sin ella o importado). Solo si aún no tiene fases. */
export const planificarProyecto = operacion("adjudicacion.planificarProyecto", async (a: Actor, id: string, entrada: unknown) => {
  exigir(a, "proyectos.editar");
  const d = validar(z.object({ plantillaVersionId: zId, inicio: zFecha }), entrada);
  await exigirProyecto(a, id);
  await enTransaccion(async () => {
    const [p] = await bd().select().from(t.proyectos).where(eq(t.proyectos.id, id)).for("update");
    if (p!.estado !== "en_desarrollo" && p!.estado !== "congelado") throw new ErrorNegocio("El proyecto está cerrado.");
    if ((await bd().select().from(t.proyectoFases).where(eq(t.proyectoFases.proyectoId, id)).limit(1)).length) throw new ErrorNegocio("Este proyecto ya tiene fases. Una plantilla solo se aplica a un proyecto sin plan.");
    await aplicarPlantilla(a, id, d.plantillaVersionId, d.inicio);
    // Los plazos ya acordados tienen prioridad sobre los que sugiere la plantilla.
    if (p!.terminoPrevisto) await bd().update(t.proyectos).set({ terminoPrevisto: p!.terminoPrevisto }).where(eq(t.proyectos.id, id));
    await auditar(a, { accion: "proyecto.plantilla", entidad: "proyecto", entidadId: id, proyectoId: id, resumen: `Aplicó una plantilla de trabajo a ${p!.codigo}` });
  });
});
/** Proyecto nacido de una oportunidad, para enlazarlo desde Comercial. No abre su ficha: eso exige el permiso de proyectos. */
export async function proyectoDeOportunidad(a: Actor, oportunidadId: string) {
  exigir(a, "comercial.leer");
  const [p] = await bd().select({ id: t.proyectos.id, codigo: t.proyectos.codigo, nombre: t.proyectos.nombre }).from(t.proyectos).where(and(eq(t.proyectos.oportunidadId, oportunidadId), eq(t.proyectos.organizacionId, a.organizacionId)));
  return p ?? null;
}
