import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { operacion } from "@/contratos/operacion";
import { bd, enTransaccion, restriccionViolada } from "@/datos/conexion";
import * as t from "@/datos/esquema";
import { esCodigoCanonico, extraerCodigo, limpiarCodigo, normalizarCodigo, tipoDesdeCodigo } from "@/dominio/codigos";
import { leerCsv } from "@/dominio/csv";
import { ErrorConflicto, ErrorNegocio, ErrorNoEncontrado, ErrorValidacion } from "@/dominio/errores";
import { exigirCodigoLibre } from "./adjudicacion";
import { sha256 } from "@/base/huella";
import { type Actor, auditar, exigir, exigirProyecto, filas, usuarioId, validar, zId, zTexto } from "./nucleo";

/**
 * Importación a revisión. Leer un archivo NO crea proyectos: deja registros pendientes que una persona concilia.
 * Admite dos formatos: el inventario de tableros de la auditoría y registros con código (CRM, Registro de ID, Master).
 */
const PERSONAL = /TRIBUTARIA/i;
type Registro = Pick<typeof t.importacionRegistros.$inferInsert, "tableroId" | "elementoId" | "codigo" | "nombre" | "estadoOrigen" | "clienteOrigen" | "original">;

export function interpretar(filasCsv: Record<string, string>[]): { fuente: string; registros: Registro[]; excluidas: number } {
  const columnas = Object.keys(filasCsv[0] ?? {});
  const tiene = (...c: string[]) => c.every((x) => columnas.includes(x));
  if (tiene("Área", "Carpeta", "Tablero", "ID", "Tipo")) {
    const registros: Registro[] = [];
    for (const f of filasCsv) {
      const { codigo, nombre } = extraerCodigo(f["Tablero"]!);
      if (PERSONAL.test(f["Área"]!) || f["Tipo"] !== "Principal" || !codigo) continue;
      registros.push({ tableroId: f["ID"]!, elementoId: "", codigo, nombre, estadoOrigen: /TERMINADOS/i.test(f["Carpeta"]!) ? "terminado" : /DESARROLLO/i.test(f["Carpeta"]!) ? "en_desarrollo" : null, clienteOrigen: null, original: f });
    }
    return { fuente: "monday:inventario", registros, excluidas: filasCsv.length - registros.length };
  }
  if (tiene("tablero_id", "elemento_id", "codigo", "nombre")) {
    const utiles = filasCsv.filter((f) => !PERSONAL.test(f["area"] ?? "") && f["nombre"]);
    return { fuente: "monday:registros", excluidas: filasCsv.length - utiles.length, registros: utiles.map((f) => ({ tableroId: f["tablero_id"]!, elementoId: f["elemento_id"]!, codigo: f["codigo"] ? limpiarCodigo(f["codigo"]) : null, nombre: f["nombre"]!, estadoOrigen: f["estado"] || null, clienteOrigen: f["cliente"] || null, original: f })) };
  }
  throw new ErrorValidacion({ archivo: "El archivo no tiene las columnas esperadas. Revisa los formatos admitidos en docs/migracion.md." });
}
export const importar = operacion("migracion.importar", async (a: Actor, archivo: string, texto: string) => {
  exigir(a, "configuracion.administrar");
  const filasCsv = leerCsv(texto);
  if (!filasCsv.length) throw new ErrorValidacion({ archivo: "El archivo no contiene filas." });
  const { fuente, registros, excluidas } = interpretar(filasCsv);
  return enTransaccion(async () => {
    const [im] = await bd().insert(t.importaciones).values({ organizacionId: a.organizacionId, fuente, archivo: archivo.slice(0, 200), sha256: sha256(texto), totalFilas: filasCsv.length, excluidas, creadoPor: usuarioId(a) }).returning();
    if (registros.length) await bd().insert(t.importacionRegistros).values(registros.map((r) => ({ ...r, importacionId: im!.id, codigoNormalizado: r.codigo ? normalizarCodigo(r.codigo) : null })));
    await auditar(a, { accion: "importacion.cargar", entidad: "importacion", entidadId: im!.id, resumen: `Cargó ${registros.length} registros de ${archivo} para revisión`, cambios: { fuente, totalFilas: filasCsv.length, excluidas } });
    return { id: im!.id, registros: registros.length, excluidas };
  }).catch((e) => { if (restriccionViolada(e) === "importaciones_archivo_unico") throw new ErrorConflicto("Este mismo archivo ya fue cargado.", { archivo: "Ya fue cargado." }); throw e; });
});

export interface RegistroRevision { id: string; tablero_id: string; elemento_id: string; codigo: string | null; codigo_normalizado: string | null; nombre: string; estado_origen: string | null; cliente_origen: string | null; estado: string; nota: string | null; proyecto_id: string | null; proyecto_codigo: string | null; archivo: string; url: string | null }
export interface GrupoRevision { clave: string; codigo: string | null; registros: RegistroRevision[]; conflictos: string[]; existente: { id: string; codigo: string; nombre: string } | null }
const comparable = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toUpperCase().replace(/\b(PROYECTO|EDIFICIO)\b/g, "").replace(/[^A-Z0-9]+/g, " ").trim();

/** Agrupa por código y explica cada conflicto. Nunca decide por la persona. */
export async function informeConciliacion(a: Actor) {
  exigir(a, "configuracion.administrar");
  const cargas = await filas<{ id: string; archivo: string; fuente: string; total_filas: number; excluidas: number; creado_en: string; registros: number }>(sql`select i.id, i.archivo, i.fuente, i.total_filas, i.excluidas, i.creado_en, (select count(*)::int from importacion_registros r where r.importacion_id = i.id) as registros from importaciones i where i.organizacion_id = ${a.organizacionId} order by i.creado_en`);
  const registros = await filas<RegistroRevision>(sql`
    select r.id, r.tablero_id, r.elemento_id, r.codigo, r.codigo_normalizado, r.nombre, r.estado_origen, r.cliente_origen, r.estado, r.nota, r.proyecto_id, p.codigo as proyecto_codigo, i.archivo, coalesce(r.original->>'URL', r.original->>'url') as url
    from importacion_registros r join importaciones i on i.id = r.importacion_id left join proyectos p on p.id = r.proyecto_id where i.organizacion_id = ${a.organizacionId} order by r.codigo_normalizado nulls last, r.nombre`);
  const existentes = new Map((await filas<{ id: string; codigo: string; nombre: string; n: string }>(sql`select id, codigo, nombre, codigo_normalizado as n from proyectos where organizacion_id = ${a.organizacionId}`)).map((p) => [p.n, p]));
  const grupos = new Map<string, GrupoRevision>();
  for (const r of registros) {
    const clave = r.codigo_normalizado ?? `sin:${r.id}`;
    const g = grupos.get(clave) ?? { clave, codigo: r.codigo, registros: [], conflictos: [], existente: r.codigo_normalizado ? (existentes.get(r.codigo_normalizado) ?? null) : null };
    g.registros.push(r);
    grupos.set(clave, g);
  }
  for (const g of grupos.values()) {
    const vivos = g.registros.filter((r) => r.estado !== "descartado");
    if (!g.codigo) { g.conflictos.push("Sin código en el origen"); continue; }
    const nombres = new Set(vivos.map((r) => comparable(r.nombre)));
    if (nombres.size > 1) g.conflictos.push(`El mismo código identifica ${nombres.size} nombres distintos`);
    const porTablero = new Map<string, number>();
    for (const r of vivos) porTablero.set(r.archivo + (r.elemento_id ? r.tablero_id : ""), (porTablero.get(r.archivo + (r.elemento_id ? r.tablero_id : "")) ?? 0) + 1);
    if (nombres.size === 1 && [...porTablero.values()].some((n) => n > 1)) g.conflictos.push("Repetido en la misma fuente con igual nombre");
    const estados = new Set(vivos.map((r) => r.estado_origen).filter(Boolean));
    if (estados.size > 1) g.conflictos.push("Estados contradictorios entre fuentes");
    if (vivos.some((r) => r.codigo && !esCodigoCanonico(r.codigo))) g.conflictos.push("Código fuera del formato habitual");
    if (g.existente && !vivos.some((r) => r.proyecto_id === g.existente!.id)) g.conflictos.push(`Ya existe ${g.existente.codigo} en SOREN`);
  }
  const lista = [...grupos.values()].sort((x, y) => y.conflictos.length - x.conflictos.length || x.clave.localeCompare(y.clave));
  return { cargas, grupos: lista, totales: { registros: registros.length, pendientes: registros.filter((r) => r.estado === "pendiente").length, conciliados: registros.filter((r) => r.estado === "conciliado").length, descartados: registros.filter((r) => r.estado === "descartado").length, conConflicto: lista.filter((g) => g.conflictos.length && g.registros.some((r) => r.estado === "pendiente")).length } };
}

const zResolver = z.discriminatedUnion("accion", [
  z.object({ accion: z.literal("crear"), codigo: zTexto(30), nombre: zTexto(200), clienteId: zId, estado: z.enum(["en_desarrollo", "congelado", "terminado"]) }),
  z.object({ accion: z.literal("vincular"), proyectoId: zId }),
  z.object({ accion: z.literal("descartar"), nota: zTexto(500) }),
]);
/** Resuelve UN registro por decisión explícita. No hay acción masiva ni fusión automática. */
export const conciliar = operacion("migracion.conciliar", async (a: Actor, registroId: string, entrada: unknown) => {
  exigir(a, "configuracion.administrar");
  const d = validar(zResolver, entrada);
  await enTransaccion(async () => {
    const [r] = await filas<{ id: string; estado: string; nombre: string; tablero_id: string; elemento_id: string; url: string | null }>(sql`
      select r.id, r.estado, r.nombre, r.tablero_id, r.elemento_id, coalesce(r.original->>'URL', r.original->>'url') as url from importacion_registros r join importaciones i on i.id = r.importacion_id where r.id = ${validar(zId, registroId)} and i.organizacion_id = ${a.organizacionId} for update of r`);
    if (!r) throw new ErrorNoEncontrado("El registro");
    if (r.estado !== "pendiente") throw new ErrorNegocio("Este registro ya fue resuelto.");
    if (d.accion === "descartar") {
      await bd().update(t.importacionRegistros).set({ estado: "descartado", nota: d.nota }).where(eq(t.importacionRegistros.id, r.id));
      await auditar(a, { accion: "importacion.descartar", entidad: "importacion_registro", entidadId: r.id, resumen: `Descartó "${r.nombre}" de la importación`, cambios: { nota: d.nota } });
      return;
    }
    let proyectoId: string;
    if (d.accion === "crear") {
      await exigirCodigoLibre(a.organizacionId, d.codigo);
      const [c] = await bd().select().from(t.clientes).where(and(eq(t.clientes.id, d.clienteId), eq(t.clientes.organizacionId, a.organizacionId)));
      if (!c) throw new ErrorValidacion({ clienteId: "Elige un cliente de la cartera." });
      const codigo = limpiarCodigo(d.codigo);
      const [p] = await bd().insert(t.proyectos).values({ organizacionId: a.organizacionId, codigo, codigoNormalizado: normalizarCodigo(codigo), nombre: d.nombre, tipo: tipoDesdeCodigo(codigo), clienteId: c.id, estado: d.estado, estadoMotivo: "Importado desde Monday" }).returning();
      proyectoId = p!.id;
    } else proyectoId = (await exigirProyecto(a, d.proyectoId)).id;
    await bd().insert(t.referenciasExternas).values({ organizacionId: a.organizacionId, sistema: "monday", tableroId: r.tablero_id, elementoId: r.elemento_id, entidad: "proyecto", entidadId: proyectoId, url: r.url });
    await bd().update(t.importacionRegistros).set({ estado: "conciliado", proyectoId }).where(eq(t.importacionRegistros.id, r.id));
    await auditar(a, { accion: d.accion === "crear" ? "importacion.crear" : "importacion.vincular", entidad: "importacion_registro", entidadId: r.id, proyectoId, resumen: `${d.accion === "crear" ? "Creó un proyecto desde" : "Vinculó a un proyecto"} "${r.nombre}"` });
  }).catch((e) => {
    const c = restriccionViolada(e);
    if (c === "referencias_externas_origen") throw new ErrorConflicto("Ese elemento de Monday ya está vinculado a un proyecto.");
    if (c === "proyectos_codigo_unico") throw new ErrorConflicto("Ese código ya identifica a otro proyecto.", { codigo: "Código en uso." });
    throw e;
  });
});
export const referenciasDe = (a: Actor, proyectoId: string) => bd().select().from(t.referenciasExternas).where(and(eq(t.referenciasExternas.organizacionId, a.organizacionId), eq(t.referenciasExternas.entidadId, proyectoId)));
