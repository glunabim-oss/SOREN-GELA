import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto";
import { and, eq, gt, isNull, lt, or, sql } from "drizzle-orm";
import { z } from "zod";
import { nuevoToken, sha256 } from "@/base/huella";
import { operacion } from "@/contratos/operacion";
import { bd, enTransaccion, restriccionViolada } from "@/datos/conexion";
import * as t from "@/datos/esquema";
import { ErrorConflicto, ErrorNegocio, ErrorNoAutenticado, ErrorNoEncontrado, ErrorValidacion } from "@/dominio/errores";
import { LISTA_ROLES, PERMISOS_SERVICIO, permisosDeRoles, type Permiso } from "@/dominio/permisos";
import { type Actor, auditar, exigir, filas, registrarEvento, usuarioId, validar, zTexto } from "./nucleo";

/* ---------- Claves ---------- */
const PARAMETROS: ScryptOptions = { N: 2 ** 17, r: 8, p: 1, maxmem: 256 * 1024 * 1024 };
const derivar = (clave: string, sal: Buffer) => new Promise<Buffer>((ok, mal) => scrypt(clave.normalize("NFKC"), sal, 32, PARAMETROS, (e, k) => (e ? mal(e) : ok(k))));
export async function cifrarClave(clave: string) {
  const sal = randomBytes(16);
  return `scrypt$17$8$1$${sal.toString("base64url")}$${(await derivar(clave, sal)).toString("base64url")}`;
}
async function verificarClave(clave: string, hash: string) {
  const [, , , , sal, esperado] = hash.split("$");
  return timingSafeEqual(await derivar(clave, Buffer.from(sal!, "base64url")), Buffer.from(esperado!, "base64url"));
}
let senuelo: Promise<string> | undefined;
const zClave = z.string().min(12, "Usa al menos 12 caracteres.").max(200);

/* ---------- Límite de intentos ---------- */
export async function limitar(clave: string, maximo: number, minutos: number) {
  const desde = new Date(Date.now() - minutos * 60_000);
  const [r] = await bd().select({ n: sql<number>`count(*)::int` }).from(t.intentosAcceso).where(and(eq(t.intentosAcceso.clave, clave), gt(t.intentosAcceso.creadoEn, desde)));
  if ((r?.n ?? 0) >= maximo) throw new ErrorNegocio(`Demasiados intentos. Espera ${minutos} minutos y vuelve a probar.`, "demasiados_intentos");
}
export const anotarIntento = (clave: string) => bd().insert(t.intentosAcceso).values({ clave });

/* ---------- Sesiones ---------- */
export const HORAS_SESION = 12;

/** `codigo`: la clave es correcta y falta el segundo factor. El token solo sirve para completar ese paso. */
export interface Ingreso { paso: "listo" | "codigo"; token: string }
export const MINUTOS_INGRESO = 10;

/** Abre la sesión de alguien que ya se identificó por completo. */
export async function abrirSesion(u: { id: string; organizacionId: string; nombre: string }, conSegundoFactor: boolean): Promise<string> {
  const token = nuevoToken();
  await bd().insert(t.sesiones).values({ tokenHash: sha256(token), usuarioId: u.id, organizacionId: u.organizacionId, conSegundoFactor, expiraEn: new Date(Date.now() + HORAS_SESION * 3_600_000) });
  await registrarEvento({ organizacionId: u.organizacionId, tipo: "usuario", id: u.id, nombre: u.nombre }, { accion: "sesion.iniciar", entidad: "usuario", entidadId: u.id, resumen: "Inició sesión" });
  return token;
}
export const iniciarSesion = operacion("identidad.iniciarSesion", async (correo: string, clave: string, ip: string): Promise<Ingreso> => {
  const c = correo.trim().toLowerCase();
  const [porCuenta, porIp] = [`cuenta:${c}`, `ip:${ip}`];
  await limitar(porCuenta, 8, 15);
  await limitar(porIp, 40, 15);
  const [u] = await bd().select({ id: t.usuarios.id, claveHash: t.usuarios.claveHash, organizacionId: t.membresias.organizacionId, nombre: t.usuarios.nombre, conFactor: t.segundosFactores.activadoEn })
    .from(t.usuarios).innerJoin(t.membresias, and(eq(t.membresias.usuarioId, t.usuarios.id), eq(t.membresias.activa, true))).leftJoin(t.segundosFactores, eq(t.segundosFactores.usuarioId, t.usuarios.id))
    .where(eq(sql`lower(${t.usuarios.correo})`, c)).orderBy(t.membresias.creadoEn).limit(1);
  // Con cuentas inexistentes se hace el mismo trabajo: el tiempo de respuesta no revela qué correos existen.
  const valida = await verificarClave(clave, u?.claveHash ?? (await (senuelo ??= cifrarClave("señuelo"))));
  if (!u || !valida) {
    await anotarIntento(porCuenta);
    await anotarIntento(porIp);
    throw new ErrorNoAutenticado("El correo o la clave no son correctos.");
  }
  await bd().delete(t.intentosAcceso).where(eq(t.intentosAcceso.clave, porCuenta));
  if (!u.conFactor) return { paso: "listo", token: await abrirSesion(u, false) };
  const token = nuevoToken();
  await bd().insert(t.ingresosPendientes).values({ tokenHash: sha256(token), usuarioId: u.id, organizacionId: u.organizacionId, expiraEn: new Date(Date.now() + MINUTOS_INGRESO * 60_000) });
  return { paso: "codigo", token };
});
export const cerrarSesion = (token: string) => bd().delete(t.sesiones).where(eq(t.sesiones.tokenHash, sha256(token)));

export interface Sesion {
  actor: Actor; correo: string; roles: string[]; organizacion: { nombre: string; esDemostracion: boolean };
  /** Lo que la persona debe resolver antes de usar SOREN. Mientras exista, la sesión no da acceso a nada más. */
  pendiente: "clave" | "segundo_factor" | null;
}

export async function leerSesion(token: string): Promise<Sesion | null> {
  const [s] = await bd().select({
    id: t.usuarios.id, nombre: t.usuarios.nombre, correo: t.usuarios.correo, debeCambiarClave: t.usuarios.debeCambiarClave,
    roles: t.membresias.roles, organizacionId: t.organizaciones.id, organizacion: t.organizaciones.nombre, esDemostracion: t.organizaciones.esDemostracion,
    exige: t.organizaciones.exigeSegundoFactor, conFactor: t.segundosFactores.activadoEn,
  }).from(t.sesiones)
    .innerJoin(t.usuarios, eq(t.usuarios.id, t.sesiones.usuarioId))
    .innerJoin(t.membresias, and(eq(t.membresias.usuarioId, t.usuarios.id), eq(t.membresias.organizacionId, t.sesiones.organizacionId), eq(t.membresias.activa, true)))
    .innerJoin(t.organizaciones, eq(t.organizaciones.id, t.sesiones.organizacionId))
    .leftJoin(t.segundosFactores, eq(t.segundosFactores.usuarioId, t.usuarios.id))
    .where(and(eq(t.sesiones.tokenHash, sha256(token)), gt(t.sesiones.expiraEn, new Date()), or(isNull(t.segundosFactores.activadoEn), t.sesiones.conSegundoFactor)));
  if (!s) return null;
  return {
    actor: { tipo: "usuario", id: s.id, nombre: s.nombre, organizacionId: s.organizacionId, permisos: permisosDeRoles(s.roles) },
    correo: s.correo, roles: s.roles, pendiente: s.debeCambiarClave ? "clave" : s.exige && !s.conFactor ? "segundo_factor" : null, organizacion: { nombre: s.organizacion, esDemostracion: s.esDemostracion },
  };
}

export const cambiarClave = operacion("identidad.cambiarClave", async (a: Actor, entrada: unknown) => {
  const d = validar(z.object({ actual: z.string().min(1, "Escribe tu clave actual."), nueva: zClave, repetir: z.string() }), entrada);
  if (d.nueva !== d.repetir) throw new ErrorValidacion({ repetir: "Las claves no coinciden." });
  const [u] = await bd().select().from(t.usuarios).where(eq(t.usuarios.id, a.id!));
  if (!u || !(await verificarClave(d.actual, u.claveHash))) throw new ErrorValidacion({ actual: "La clave actual no es correcta." });
  const claveHash = await cifrarClave(d.nueva);
  await enTransaccion(async () => {
    await bd().update(t.usuarios).set({ claveHash, debeCambiarClave: false }).where(eq(t.usuarios.id, u.id));
    await bd().delete(t.sesiones).where(eq(t.sesiones.usuarioId, u.id));
    await bd().delete(t.ingresosPendientes).where(eq(t.ingresosPendientes.usuarioId, u.id));
    await auditar(a, { accion: "usuario.cambiar_clave", entidad: "usuario", entidadId: u.id, resumen: "Cambió su clave" });
  });
});

/* ---------- Usuarios ---------- */
const zUsuario = z.object({ correo: z.email("Indica un correo válido."), nombre: zTexto(120), roles: z.array(z.enum(LISTA_ROLES)).min(1, "Asigna al menos un rol.") });

export const crearUsuario = operacion("identidad.crearUsuario", async (a: Actor, entrada: unknown): Promise<{ id: string; claveInicial: string }> => {
  exigir(a, "configuracion.administrar");
  const d = validar(zUsuario, entrada);
  const claveInicial = randomBytes(12).toString("base64url");
  const claveHash = await cifrarClave(claveInicial);
  try {
    return await enTransaccion(async () => {
      const [u] = await bd().insert(t.usuarios).values({ correo: d.correo.toLowerCase(), nombre: d.nombre, claveHash, debeCambiarClave: true }).returning();
      await bd().insert(t.membresias).values({ organizacionId: a.organizacionId, usuarioId: u!.id, roles: d.roles });
      await auditar(a, { accion: "usuario.crear", entidad: "usuario", entidadId: u!.id, resumen: `Creó la cuenta de ${d.nombre}`, cambios: { roles: d.roles } });
      return { id: u!.id, claveInicial };
    });
  } catch (e) {
    if (restriccionViolada(e) === "usuarios_correo_unico") throw new ErrorConflicto("Ya existe una cuenta con ese correo.", { correo: "Ya existe una cuenta con ese correo." });
    throw e;
  }
});

export const actualizarMembresia = operacion("identidad.actualizarMembresia", async (a: Actor, entrada: unknown) => {
  exigir(a, "configuracion.administrar");
  const d = validar(z.object({ usuarioId: z.uuid(), roles: zUsuario.shape.roles, activa: z.boolean() }), entrada);
  if (d.usuarioId === a.id && (!d.activa || !d.roles.includes("administrador"))) throw new ErrorNegocio("No puedes quitarte a ti mismo el acceso de administrador.");
  await enTransaccion(async () => {
    const [m] = await bd().update(t.membresias).set({ roles: d.roles, activa: d.activa }).where(and(eq(t.membresias.organizacionId, a.organizacionId), eq(t.membresias.usuarioId, d.usuarioId))).returning();
    if (!m) throw new ErrorNoEncontrado("La cuenta");
    if (!d.activa) await bd().delete(t.sesiones).where(and(eq(t.sesiones.usuarioId, d.usuarioId), eq(t.sesiones.organizacionId, a.organizacionId)));
    await auditar(a, { accion: "usuario.actualizar", entidad: "usuario", entidadId: d.usuarioId, resumen: d.activa ? "Actualizó los roles de una cuenta" : "Desactivó una cuenta", cambios: { roles: d.roles, activa: d.activa } });
  });
});
export async function listarUsuarios(a: Actor) {
  exigir(a, "configuracion.administrar");
  return filas<{ id: string; nombre: string; correo: string; roles: string[]; activa: boolean; con_factor: boolean }>(sql`
    select u.id, u.nombre, u.correo, m.roles, m.activa, f.activado_en is not null as con_factor from membresias m join usuarios u on u.id = m.usuario_id left join segundos_factores f on f.usuario_id = u.id where m.organizacion_id = ${a.organizacionId} order by m.activa desc, u.nombre`);
}

/* ---------- Credenciales de servicio ---------- */
export const crearCredencial = operacion("identidad.crearCredencial", async (a: Actor, entrada: unknown): Promise<{ id: string; secreto: string }> => {
  exigir(a, "configuracion.administrar");
  const d = validar(z.object({ nombre: zTexto(80), permisos: z.array(z.enum(PERMISOS_SERVICIO)).min(1, "Elige al menos un permiso."), dias: z.coerce.number().int().min(1).max(365) }), entrada);
  const prefijo = randomBytes(6).toString("hex");
  const secreto = nuevoToken();
  return enTransaccion(async () => {
    const [c] = await bd().insert(t.credencialesServicio).values({
      organizacionId: a.organizacionId, nombre: d.nombre, prefijo, secretoHash: sha256(secreto), permisos: d.permisos, expiraEn: new Date(Date.now() + d.dias * 86_400_000), creadaPor: usuarioId(a),
    }).returning();
    await auditar(a, { accion: "credencial.crear", entidad: "credencial", entidadId: c!.id, resumen: `Creó la credencial "${d.nombre}"`, cambios: { permisos: d.permisos, dias: d.dias } });
    return { id: c!.id, secreto: `soren_${prefijo}_${secreto}` };
  });
});
export const revocarCredencial = operacion("identidad.revocarCredencial", async (a: Actor, id: string) => {
  exigir(a, "configuracion.administrar");
  await enTransaccion(async () => {
    const [c] = await bd().update(t.credencialesServicio).set({ revocadaEn: new Date() }).where(and(eq(t.credencialesServicio.id, id), eq(t.credencialesServicio.organizacionId, a.organizacionId), isNull(t.credencialesServicio.revocadaEn))).returning();
    if (!c) throw new ErrorNoEncontrado("La credencial");
    await auditar(a, { accion: "credencial.revocar", entidad: "credencial", entidadId: id, resumen: `Revocó la credencial "${c.nombre}"` });
  });
});
export async function listarCredenciales(a: Actor) {
  if (!a.permisos.has("direccion.leer")) exigir(a, "configuracion.administrar");
  return bd().select({ id: t.credencialesServicio.id, nombre: t.credencialesServicio.nombre, prefijo: t.credencialesServicio.prefijo, permisos: t.credencialesServicio.permisos, expiraEn: t.credencialesServicio.expiraEn, revocadaEn: t.credencialesServicio.revocadaEn, ultimoUsoEn: t.credencialesServicio.ultimoUsoEn })
    .from(t.credencialesServicio).where(eq(t.credencialesServicio.organizacionId, a.organizacionId)).orderBy(sql`${t.credencialesServicio.revocadaEn} nulls first`, t.credencialesServicio.creadoEn);
}
export async function actorDeCredencial(valor: string): Promise<Actor | null> {
  const m = /^soren_([0-9a-f]{12})_([\w-]{43})$/.exec(valor);
  if (!m) return null;
  const [c] = await bd().select().from(t.credencialesServicio).where(eq(t.credencialesServicio.prefijo, m[1]!));
  if (!c || c.revocadaEn || (c.expiraEn && c.expiraEn < new Date()) || !timingSafeEqual(Buffer.from(c.secretoHash), Buffer.from(sha256(m[2]!)))) return null;
  await bd().update(t.credencialesServicio).set({ ultimoUsoEn: new Date() }).where(eq(t.credencialesServicio.id, c.id));
  // Se vuelve a filtrar al leer: aunque la fila se altere, un servicio nunca supera su techo.
  const techo = new Set<string>(PERMISOS_SERVICIO);
  return { tipo: "servicio", id: c.id, nombre: c.nombre, organizacionId: c.organizacionId, permisos: new Set(c.permisos.filter((p) => techo.has(p)) as Permiso[]) };
}

export async function limpiarVencidos() {
  const ahora = new Date();
  await bd().delete(t.sesiones).where(lt(t.sesiones.expiraEn, ahora));
  await bd().delete(t.ingresosPendientes).where(lt(t.ingresosPendientes.expiraEn, ahora));
  await bd().delete(t.portalSesiones).where(lt(t.portalSesiones.expiraEn, ahora));
  await bd().delete(t.intentosAcceso).where(lt(t.intentosAcceso.creadoEn, new Date(+ahora - 86_400_000)));
  await bd().delete(t.idempotencia).where(lt(t.idempotencia.creadoEn, new Date(+ahora - 7 * 86_400_000)));
}
