import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { anotarRegistro } from "@/observabilidad/contexto";
import { operacion } from "@/contratos/operacion";
import { bd, enTransaccion } from "@/datos/conexion";
import * as t from "@/datos/esquema";
import { ErrorNegocio, ErrorNoAutenticado, ErrorNoEncontrado, ErrorValidacion } from "@/dominio/errores";
import { almacen } from "@/integraciones/almacen";
import { nuevoToken, sha256 } from "@/base/huella";
import { anotarIntento, limitar } from "./identidad";
import { type Actor, auditar, exigir, exigirProyecto, filas, registrarEvento, usuarioId, validar, zId, zTexto, zTextoOpcional } from "./nucleo";

/* ====================== Lado interno: publicar y autorizar ====================== */
export const ESTADOS_PUBLICOS = ["En inicio", "En desarrollo", "En revisión del cliente", "En pausa", "Finalizado"] as const;
const zPublicacion = z.object({
  estado: z.enum(ESTADOS_PUBLICOS), resumen: zTexto(4000), avance: zTextoOpcional(4000),
  hitos: z.array(zId).default([]), entregables: z.array(zId).default([]), documentos: z.array(zId).default([]),
});
/**
 * Publica una copia de lo elegido. Nada interno viaja al portal salvo los campos enumerados aquí:
 * no hay importes, responsables, observaciones ni notas.
 */
export const publicar = operacion("portal.publicar", async (a: Actor, proyectoId: string, entrada: unknown) => {
  exigir(a, "portal.publicar");
  const p = await exigirProyecto(a, proyectoId);
  const d = validar(zPublicacion, entrada);
  return enTransaccion(async () => {
    await bd().execute(sql`select 1 from proyectos where id = ${p.id} for update`);
    const hitos = (await bd().select().from(t.hitos).where(eq(t.hitos.proyectoId, p.id)).orderBy(t.hitos.fecha)).filter((h) => d.hitos.includes(h.id));
    const entregables = (await bd().select().from(t.entregables).where(eq(t.entregables.proyectoId, p.id)).orderBy(t.entregables.vence, t.entregables.nombre)).filter((e) => d.entregables.includes(e.id));
    const documentos = d.documentos.length ? await filas<{ version_id: string; titulo: string }>(sql`
      select v.id as version_id, d.titulo from documentos d join documento_versiones v on v.documento_id = d.id
      where d.proyecto_id = ${p.id} and d.ambito = 'proyecto' and d.archivado_en is null and v.id in (${sql.join(d.documentos.map((x) => sql`${x}::uuid`), sql`, `)})`) : [];
    if (hitos.length !== d.hitos.length || entregables.length !== d.entregables.length || documentos.length !== d.documentos.length) throw new ErrorNegocio("Parte del contenido elegido cambió o no pertenece al proyecto. Vuelve a revisarlo antes de publicar.");
    const [n] = await filas<{ n: number }>(sql`select coalesce(max(version), 0)::int + 1 as n from publicaciones where proyecto_id = ${p.id}`);
    const contenido: t.ContenidoPublicado = {
      proyecto: { codigo: p.codigo, nombre: p.nombre }, estado: d.estado, resumen: d.resumen, avance: d.avance,
      hitos: hitos.map((h) => ({ nombre: h.nombre, fecha: h.fecha, cumplidoEn: h.cumplidoEn })),
      entregables: entregables.map((e) => ({ nombre: e.nombre, estado: e.estado === "aprobado" || e.estado === "entregado" ? "Disponible" : "En preparación" })),
    };
    const [pub] = await bd().insert(t.publicaciones).values({ proyectoId: p.id, version: n!.n, contenido, publicadoPor: usuarioId(a) }).returning();
    if (documentos.length) await bd().insert(t.publicacionDocumentos).values(documentos.map((x) => ({ publicacionId: pub!.id, documentoVersionId: x.version_id, titulo: x.titulo })));
    await auditar(a, { accion: "portal.publicar", entidad: "publicacion", entidadId: pub!.id, proyectoId: p.id, resumen: `Publicó la versión ${pub!.version} de ${p.codigo} para el cliente`, cambios: { hitos: hitos.length, entregables: entregables.length, documentos: documentos.length } });
    return pub!;
  });
});
export const retirarPublicacion = operacion("portal.retirarPublicacion", async (a: Actor, id: string) => {
  exigir(a, "portal.publicar");
  const [pub] = await bd().select().from(t.publicaciones).where(eq(t.publicaciones.id, validar(zId, id)));
  if (!pub) throw new ErrorNoEncontrado("La publicación");
  const p = await exigirProyecto(a, pub.proyectoId);
  await enTransaccion(async () => {
    await bd().update(t.publicaciones).set({ retiradaEn: new Date() }).where(and(eq(t.publicaciones.id, id), isNull(t.publicaciones.retiradaEn)));
    await auditar(a, { accion: "portal.retirar", entidad: "publicacion", entidadId: id, proyectoId: p.id, resumen: `Retiró del portal la versión ${pub.version} de ${p.codigo}` });
  });
});
export async function publicacionesDe(a: Actor, proyectoId: string) {
  await exigirProyecto(a, proyectoId);
  return filas<{ id: string; version: number; contenido: t.ContenidoPublicado; autor: string | null; publicado_en: string; retirada_en: string | null; documentos: { id: string; titulo: string }[] }>(sql`
    select p.id, p.version, p.contenido, u.nombre as autor, p.publicado_en, p.retirada_en, coalesce((select json_agg(json_build_object('id', d.documento_version_id, 'titulo', d.titulo)) from publicacion_documentos d where d.publicacion_id = p.id), '[]') as documentos
    from publicaciones p left join usuarios u on u.id = p.publicado_por where p.proyecto_id = ${proyectoId} order by p.version desc`);
}

/** Crea un acceso para una persona del cliente. El enlace se muestra una sola vez; en la base queda solo su huella. */
export const crearAcceso = operacion("portal.crearAcceso", async (a: Actor, entrada: unknown) => {
  exigir(a, "portal.publicar");
  const d = validar(z.object({ nombre: zTexto(120), correo: z.email("Indica un correo válido."), dias: z.coerce.number().int().min(1, "Mínimo 1 día.").max(365, "Máximo 365 días."), proyectos: z.array(zId).min(1, "Elige al menos un proyecto.") }), entrada);
  const proyectos: Awaited<ReturnType<typeof exigirProyecto>>[] = [];
  for (const id of new Set(d.proyectos)) proyectos.push(await exigirProyecto(a, id));
  const clienteId = proyectos[0]!.clienteId;
  if (proyectos.some((p) => p.clienteId !== clienteId)) throw new ErrorValidacion({ proyectos: "Un acceso solo puede incluir proyectos del mismo cliente." });
  const token = nuevoToken();
  return enTransaccion(async () => {
    const [ac] = await bd().insert(t.portalAccesos).values({ organizacionId: a.organizacionId, clienteId, nombre: d.nombre, correo: d.correo.toLowerCase(), tokenHash: sha256(token), expiraEn: new Date(Date.now() + d.dias * 86_400_000), creadoPor: usuarioId(a) }).returning();
    await bd().insert(t.portalAccesoProyectos).values(proyectos.map((p) => ({ accesoId: ac!.id, proyectoId: p.id, clienteId })));
    for (const p of proyectos) await auditar(a, { accion: "portal.acceso_crear", entidad: "portal_acceso", entidadId: ac!.id, proyectoId: p.id, resumen: `Dio acceso al portal de ${p.codigo} a ${d.nombre}`, cambios: { dias: d.dias } });
    return { id: ac!.id, enlace: `${process.env.URL_PORTAL}/portal/acceso/${token}`, token };
  });
});
export const revocarAcceso = operacion("portal.revocarAcceso", async (a: Actor, id: string) => {
  exigir(a, "portal.publicar");
  await enTransaccion(async () => {
    const [ac] = await bd().update(t.portalAccesos).set({ revocadoEn: new Date() }).where(and(eq(t.portalAccesos.id, validar(zId, id)), eq(t.portalAccesos.organizacionId, a.organizacionId), isNull(t.portalAccesos.revocadoEn))).returning();
    if (!ac) throw new ErrorNoEncontrado("El acceso");
    await bd().delete(t.portalSesiones).where(eq(t.portalSesiones.accesoId, id));
    const [p] = await bd().select().from(t.portalAccesoProyectos).where(eq(t.portalAccesoProyectos.accesoId, id)).limit(1);
    await auditar(a, { accion: "portal.acceso_revocar", entidad: "portal_acceso", entidadId: id, proyectoId: p?.proyectoId, resumen: `Revocó el acceso al portal de ${ac.nombre}` });
  });
});
export async function accesosDe(a: Actor, proyectoId: string) {
  exigir(a, "portal.publicar");
  await exigirProyecto(a, proyectoId);
  return filas<{ id: string; nombre: string; correo: string; expira_en: string; revocado_en: string | null; ultimo_uso_en: string | null; vencido: boolean }>(sql`
    select ac.id, ac.nombre, ac.correo, ac.expira_en, ac.revocado_en, ac.ultimo_uso_en, ac.expira_en < now() as vencido from portal_accesos ac join portal_acceso_proyectos ap on ap.acceso_id = ac.id where ap.proyecto_id = ${proyectoId} order by ac.creado_en desc`);
}

/* ====================== Lado cliente: solo lectura ====================== */
export interface VisitanteCliente { accesoId: string; clienteId: string; cliente: string; nombre: string; organizacion: string; esDemostracion: boolean }
const HORAS_PORTAL = 8;

export const canjearAcceso = operacion("portal.canjearAcceso", async (token: string, ip: string): Promise<string> => {
  await limitar(`portal:${ip}`, 20, 15);
  const [ac] = await bd().select({ id: t.portalAccesos.id, organizacionId: t.portalAccesos.organizacionId, nombre: t.portalAccesos.nombre, expiraEn: t.portalAccesos.expiraEn }).from(t.portalAccesos).where(and(eq(t.portalAccesos.tokenHash, sha256(token)), isNull(t.portalAccesos.revocadoEn), gt(t.portalAccesos.expiraEn, new Date())));
  if (!ac) {
    await anotarIntento(`portal:${ip}`);
    throw new ErrorNoAutenticado("Este enlace venció o fue revocado. Pide uno nuevo a tu contacto en la empresa.");
  }
  const sesion = nuevoToken();
  await enTransaccion(async () => {
    await bd().insert(t.portalSesiones).values({ tokenHash: sha256(sesion), accesoId: ac.id, expiraEn: new Date(Math.min(Date.now() + HORAS_PORTAL * 3_600_000, +ac.expiraEn)) });
    await bd().update(t.portalAccesos).set({ ultimoUsoEn: new Date() }).where(eq(t.portalAccesos.id, ac.id));
    await registrarEvento({ organizacionId: ac.organizacionId, tipo: "cliente", id: ac.id, nombre: ac.nombre }, { accion: "portal.ingresar", entidad: "portal_acceso", entidadId: ac.id, resumen: "Ingresó al portal del cliente" });
  });
  return sesion;
});
export const cerrarSesionPortal = (token: string) => bd().delete(t.portalSesiones).where(eq(t.portalSesiones.tokenHash, sha256(token)));

/** La revocación y el vencimiento del acceso se comprueban en cada petición. */
export async function leerVisitante(token: string): Promise<VisitanteCliente | null> {
  const [v] = await bd().select({ accesoId: t.portalAccesos.id, clienteId: t.portalAccesos.clienteId, cliente: t.clientes.nombre, nombre: t.portalAccesos.nombre, organizacion: t.organizaciones.nombre, esDemostracion: t.organizaciones.esDemostracion })
    .from(t.portalSesiones).innerJoin(t.portalAccesos, eq(t.portalAccesos.id, t.portalSesiones.accesoId)).innerJoin(t.clientes, eq(t.clientes.id, t.portalAccesos.clienteId)).innerJoin(t.organizaciones, eq(t.organizaciones.id, t.portalAccesos.organizacionId))
    .where(and(eq(t.portalSesiones.tokenHash, sha256(token)), gt(t.portalSesiones.expiraEn, new Date()), isNull(t.portalAccesos.revocadoEn), gt(t.portalAccesos.expiraEn, new Date())));
  return v ?? null;
}
const vigente = sql`pu.retirada_en is null and pu.version = (select max(x.version) from publicaciones x where x.proyecto_id = pu.proyecto_id and x.retirada_en is null)`;

export async function proyectosPublicados(v: VisitanteCliente) {
  return filas<{ proyecto_id: string; contenido: t.ContenidoPublicado; publicado_en: string }>(sql`
    select pu.proyecto_id, pu.contenido, pu.publicado_en from publicaciones pu join portal_acceso_proyectos ap on ap.proyecto_id = pu.proyecto_id where ap.acceso_id = ${v.accesoId} and ${vigente} order by pu.publicado_en desc`);
}
export async function proyectoPublicado(v: VisitanteCliente, proyectoId: string) {
  const [pub] = z.uuid().safeParse(proyectoId).success ? await filas<{ id: string; contenido: t.ContenidoPublicado; publicado_en: string }>(sql`
    select pu.id, pu.contenido, pu.publicado_en from publicaciones pu join portal_acceso_proyectos ap on ap.proyecto_id = pu.proyecto_id where ap.acceso_id = ${v.accesoId} and pu.proyecto_id = ${proyectoId} and ${vigente}`) : [];
  if (!pub) throw new ErrorNoEncontrado("El proyecto");
  const documentos = await filas<{ id: string; titulo: string; nombre_archivo: string; bytes: string }>(sql`select v.id, d.titulo, v.nombre_archivo, v.bytes from publicacion_documentos d join documento_versiones v on v.id = d.documento_version_id where d.publicacion_id = ${pub.id} order by d.titulo`);
  const avances = (await bd().select({ id: t.publicaciones.id, contenido: t.publicaciones.contenido, publicadoEn: t.publicaciones.publicadoEn }).from(t.publicaciones)
    .where(and(eq(t.publicaciones.proyectoId, proyectoId), isNull(t.publicaciones.retiradaEn))).orderBy(desc(t.publicaciones.version))).filter((x) => x.contenido.avance).map((x) => ({ id: x.id, texto: x.contenido.avance!, publicadoEn: x.publicadoEn }));
  return { ...pub, documentos, avances };
}
/** Solo se descargan versiones incluidas en la publicación vigente de un proyecto autorizado. */
export const abrirDocumentoPublicado = operacion("portal.abrirDocumentoPublicado", async (v: VisitanteCliente, versionId: string) => {
  const [x] = z.uuid().safeParse(versionId).success ? await filas<{ id: string }>(sql`
    select d.documento_version_id as id from publicacion_documentos d join publicaciones pu on pu.id = d.publicacion_id join portal_acceso_proyectos ap on ap.proyecto_id = pu.proyecto_id where ap.acceso_id = ${v.accesoId} and d.documento_version_id = ${versionId} and ${vigente}`) : [];
  if (!x) throw new ErrorNoEncontrado("El documento");
  const [version] = await bd().select({ id: t.documentoVersiones.id, claveAlmacen: t.documentoVersiones.claveAlmacen, nombreArchivo: t.documentoVersiones.nombreArchivo, tipoMime: t.documentoVersiones.tipoMime, bytes: t.documentoVersiones.bytes }).from(t.documentoVersiones).where(eq(t.documentoVersiones.id, x.id));
  anotarRegistro("documento_version", version!.id); anotarRegistro("portal_acceso", v.accesoId);
  return { version: version!, contenido: await (await almacen()).abrir(version!.claveAlmacen) };
});
