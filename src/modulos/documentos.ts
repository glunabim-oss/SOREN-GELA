import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { anotarRegistro } from "@/observabilidad/contexto";
import { operacion } from "@/contratos/operacion";
import { bd, enTransaccion } from "@/datos/conexion";
import * as t from "@/datos/esquema";
import { VISIBILIDAD_AMBITO } from "@/dominio/auditoria";
import { ErrorNoEncontrado, ErrorPermiso, ErrorValidacion } from "@/dominio/errores";
import { almacen } from "@/integraciones/almacen";
import { obtenerOportunidad } from "./comercial";
import { sha256 } from "@/base/huella";
import { type Actor, auditar, contiene, exigir, exigirProyecto, filas, paginar, proyectosVisibles, puede, usuarioId, validar, zId, zIdOpcional, zTexto } from "./nucleo";

export const CATEGORIAS = ["documento", "plano", "modelo", "contrato", "presupuesto", "respaldo", "otro"] as const;
export type Ambito = "proyecto" | "comercial" | "finanzas";
const zDocumento = z.object({ titulo: zTexto(200), categoria: z.enum(CATEGORIAS).default("documento"), ambito: z.enum(["proyecto", "comercial", "finanzas"]).default("proyecto"), proyectoId: zIdOpcional, oportunidadId: zIdOpcional });

/** Cada ámbito tiene su propio permiso: un respaldo bancario no se ve por participar en el proyecto. */
function visibles(a: Actor) {
  return sql`((d.ambito = 'proyecto' and ${proyectosVisibles(a)}) or (d.ambito = 'comercial' and ${puede(a, "comercial.leer")}) or (d.ambito = 'finanzas' and ${puede(a, "finanzas.leer")}))`;
}
async function exigirDestino(a: Actor, d: z.output<typeof zDocumento>) {
  if (a.tipo !== "usuario") throw new ErrorPermiso();
  if (d.ambito === "proyecto") exigir(a, "documentos.editar");
  if (d.ambito === "finanzas") exigir(a, "finanzas.editar");
  if (d.ambito === "comercial") exigir(a, "comercial.editar");
  if (d.ambito === "comercial" ? !d.oportunidadId : !d.proyectoId) throw new ErrorValidacion({ proyectoId: "Indica a qué registro pertenece el documento." });
  if (d.proyectoId) await exigirProyecto(a, d.proyectoId);
  if (d.oportunidadId) await obtenerOportunidad(a, d.oportunidadId);
}

export interface Archivo { nombre: string; tipoMime: string; datos: Buffer }
const nombreSeguro = (n: string) => n.normalize("NFC").replace(/[\u0000-\u001f\u007f/\\"]/g, "_").slice(-180) || "archivo";

/** Sube un archivo como documento nuevo o, con documentoId, como su versión siguiente. */
export const subirArchivo = operacion("documentos.subirArchivo", async (a: Actor, entrada: unknown, archivo: Archivo, documentoId?: string | null) => {
  if (!archivo.datos.length) throw new ErrorValidacion({ archivo: "Elige un archivo con contenido." });
  const maximo = Number(process.env.SUBIDA_MAXIMA_MB ?? 50);
  if (archivo.datos.length > maximo * 1024 * 1024) throw new ErrorValidacion({ archivo: `El archivo supera ${maximo} MB. Para modelos pesados, vincula su enlace.` });
  let existente: typeof t.documentos.$inferSelect | undefined;
  if (documentoId) {
    existente = await obtenerDocumento(a, documentoId);
    if (existente.enlace) throw new ErrorValidacion({ archivo: "Este documento es un enlace y no admite versiones de archivo." });
  }
  const d = validar(zDocumento, existente ?? entrada);
  await exigirDestino(a, d);
  const clave = `${a.organizacionId}/${new Date().toISOString().slice(0, 7)}/${randomUUID()}`;
  await (await almacen()).guardar(clave, archivo.datos, archivo.tipoMime);
  try {
    return await enTransaccion(async () => {
      const doc = existente ?? (await bd().insert(t.documentos).values({ ...d, organizacionId: a.organizacionId, creadoPor: usuarioId(a) }).returning())[0]!;
      await bd().execute(sql`select 1 from documentos where id = ${doc.id} for update`);
      const [n] = await filas<{ n: number }>(sql`select coalesce(max(numero), 0)::int + 1 as n from documento_versiones where documento_id = ${doc.id}`);
      const nombreArchivo = nombreSeguro(archivo.nombre);
      const [v] = await bd().insert(t.documentoVersiones).values({ documentoId: doc.id, numero: n!.n, claveAlmacen: clave, nombreArchivo, tipoMime: archivo.tipoMime || "application/octet-stream", bytes: archivo.datos.length, sha256: sha256(archivo.datos), subidoPor: usuarioId(a) }).returning();
      await auditar(a, { accion: "documento.subir", entidad: "documento", entidadId: doc.id, proyectoId: doc.proyectoId, visibilidad: VISIBILIDAD_AMBITO[doc.ambito as Ambito], resumen: `Subió "${doc.titulo}" v${n!.n}`, cambios: { archivo: nombreArchivo, bytes: archivo.datos.length } });
      return { documentoId: doc.id, versionId: v!.id };
    });
  } catch (e) {
    await (await almacen()).borrar(clave).catch(() => {});
    throw e;
  }
});
export const vincularEnlace = operacion("documentos.vincularEnlace", async (a: Actor, entrada: unknown) => {
  const { enlace, ...d } = validar(zDocumento.extend({ enlace: z.url({ protocol: /^https$/, error: "Indica una dirección que comience con https://" }) }), entrada);
  await exigirDestino(a, d);
  await enTransaccion(async () => {
    const [doc] = await bd().insert(t.documentos).values({ ...d, enlace, organizacionId: a.organizacionId, creadoPor: usuarioId(a) }).returning();
    await auditar(a, { accion: "documento.vincular", entidad: "documento", entidadId: doc!.id, proyectoId: d.proyectoId, visibilidad: VISIBILIDAD_AMBITO[d.ambito], resumen: `Vinculó "${d.titulo}"` });
  });
});
export async function obtenerDocumento(a: Actor, id: string) {
  const [v] = z.uuid().safeParse(id).success ? await filas(sql`select d.id from documentos d left join proyectos p on p.id = d.proyecto_id where d.id = ${id} and d.organizacion_id = ${a.organizacionId} and d.archivado_en is null and ${visibles(a)}`) : [];
  if (!v) throw new ErrorNoEncontrado("El documento");
  return (await bd().select().from(t.documentos).where(eq(t.documentos.id, id)))[0]!;
}
export const archivarDocumento = operacion("documentos.archivarDocumento", async (a: Actor, id: string) => {
  const d = await obtenerDocumento(a, validar(zId, id));
  await exigirDestino(a, validar(zDocumento, d));
  await enTransaccion(async () => {
    await bd().update(t.documentos).set({ archivadoEn: new Date() }).where(eq(t.documentos.id, id));
    await auditar(a, { accion: "documento.archivar", entidad: "documento", entidadId: id, proyectoId: d.proyectoId, visibilidad: VISIBILIDAD_AMBITO[d.ambito as Ambito], resumen: `Archivó "${d.titulo}"` });
  });
});
export interface FilaDocumento { id: string; titulo: string; categoria: string; ambito: string; enlace: string | null; codigo: string | null; proyecto_id: string | null; oportunidad: string | null; oportunidad_id: string | null; version_id: string | null; version: number | null; nombre_archivo: string | null; bytes: string | null; autor: string | null; fecha: string }
export async function listarDocumentos(a: Actor, f: { q?: string; categoria?: string; proyectoId?: string; oportunidadId?: string; ambito?: Ambito; pagina?: number; porPagina?: number } = {}) {
  return paginar<FilaDocumento>(sql`
    select d.id, d.titulo, d.categoria, d.ambito, d.enlace, p.codigo, d.proyecto_id, o.nombre as oportunidad, d.oportunidad_id, v.id as version_id, v.numero as version, v.nombre_archivo, v.bytes, u.nombre as autor, coalesce(v.creado_en, d.creado_en) as fecha, count(*) over() as total_filas
    from documentos d left join proyectos p on p.id = d.proyecto_id left join oportunidades o on o.id = d.oportunidad_id left join lateral (select * from documento_versiones where documento_id = d.id order by numero desc limit 1) v on true left join usuarios u on u.id = coalesce(v.subido_por, d.creado_por)
    where d.organizacion_id = ${a.organizacionId} and d.archivado_en is null and ${visibles(a)} and ${f.proyectoId ? sql`d.proyecto_id = ${f.proyectoId}` : sql`true`} and ${f.oportunidadId ? sql`d.oportunidad_id = ${f.oportunidadId}` : sql`true`}
      and ${f.ambito ? sql`d.ambito = ${f.ambito}` : sql`true`} and ${f.categoria ? sql`d.categoria = ${f.categoria}` : sql`true`} and ${contiene(sql`d.titulo || ' ' || coalesce(v.nombre_archivo, '')`, f.q)}
    order by fecha desc, d.id`, f.pagina, f.porPagina);
}
/** Autoriza y abre una versión. La comprobación se repite en cada descarga. */
export const abrirVersion = operacion("documentos.abrirVersion", async (a: Actor, versionId: string) => {
  const [v] = z.uuid().safeParse(versionId).success ? await bd().select().from(t.documentoVersiones).where(and(eq(t.documentoVersiones.id, versionId))) : [];
  if (!v) throw new ErrorNoEncontrado("El archivo");
  await obtenerDocumento(a, v.documentoId);
  anotarRegistro("documento_version", v.id);
  return { version: v, contenido: await (await almacen()).abrir(v.claveAlmacen) };
});
