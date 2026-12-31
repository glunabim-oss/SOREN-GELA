import { randomBytes } from "node:crypto";
import { and, eq, gt, isNull, lt, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { cifrar, descifrar, huellaConClave } from "@/base/cifrado";
import { sha256 } from "@/base/huella";
import { base32, direccionTotp, pasoDelCodigo } from "@/base/totp";
import { operacion } from "@/contratos/operacion";
import { bd, enTransaccion } from "@/datos/conexion";
import * as t from "@/datos/esquema";
import { ErrorNegocio, ErrorNoAutenticado, ErrorNoEncontrado, ErrorPermiso, ErrorValidacion } from "@/dominio/errores";
import { abrirSesion, anotarIntento, limitar } from "./identidad";
import { type Actor, auditar, exigir, registrarEvento, validar } from "./nucleo";

const CODIGOS = 10, MINUTOS_NUEVO = 10, INTENTOS = 5;
type Persona = { id: string; organizacionId: string; nombre: string };
const persona = (a: Actor): Persona => { if (a.tipo !== "usuario" || !a.id) throw new ErrorPermiso(); return { id: a.id, organizacionId: a.organizacionId, nombre: a.nombre }; };
const zCodigo = z.object({ codigo: z.string("Escribe el código.").trim().min(1, "Escribe el código.").max(40) });
const reciente = () => new Date(Date.now() - MINUTOS_NUEVO * 60_000);

/* ---------- Comprobar un código ---------- */
/** Gasta el código si es válido. El gasto es una sola instrucción: de dos usos simultáneos, solo uno pasa. */
async function gastar(usuarioId: string, escrito: string): Promise<"app" | "respaldo" | null> {
  const codigo = escrito.replace(/[\s-]/g, "").toUpperCase();
  const [f] = await bd().select().from(t.segundosFactores).where(eq(t.segundosFactores.usuarioId, usuarioId));
  if (!f?.secreto) return null;
  if (/^\d{6}$/.test(codigo)) {
    const paso = pasoDelCodigo(descifrar(f.secreto, usuarioId), codigo);
    if (paso === null) return null;
    return (await bd().update(t.segundosFactores).set({ ultimoPaso: paso }).where(and(eq(t.segundosFactores.usuarioId, usuarioId), eq(t.segundosFactores.secreto, f.secreto), lt(t.segundosFactores.ultimoPaso, paso))).returning()).length ? "app" : null;
  }
  return (await bd().update(t.codigosRespaldo).set({ usadoEn: new Date() }).where(and(eq(t.codigosRespaldo.usuarioId, usuarioId), eq(t.codigosRespaldo.huella, huellaConClave(codigo)), isNull(t.codigosRespaldo.usadoEn))).returning()).length ? "respaldo" : null;
}
const evento = (p: Persona, accion: string, resumen: string) => registrarEvento({ ...p, tipo: "usuario" }, { accion, entidad: "usuario", entidadId: p.id, resumen });
const restantes = (usuarioId: string) => bd().$count(t.codigosRespaldo, and(eq(t.codigosRespaldo.usuarioId, usuarioId), isNull(t.codigosRespaldo.usadoEn)));
/** Fuera de una transacción: el intento fallido debe quedar registrado aunque la operación se rechace. */
async function comprobar(p: Persona, entrada: unknown) {
  const { codigo } = validar(zCodigo, entrada), k = `codigo:${p.id}`;
  await limitar(k, INTENTOS, 15);
  // Se anota antes de comprobar y se vuelve a contar: una ráfaga simultánea tampoco pasa del máximo.
  await anotarIntento(k);
  await limitar(k, INTENTOS + 1, 15);
  const metodo = await gastar(p.id, codigo);
  if (!metodo) {
    await evento(p, "segundo_factor.rechazar", "Escribió un código de ingreso que no era válido");
    throw new ErrorValidacion({ codigo: "El código no es correcto o ya se usó. Espera al siguiente y vuelve a probar." });
  }
  await bd().delete(t.intentosAcceso).where(eq(t.intentosAcceso.clave, k));
  if (metodo === "respaldo") await evento(p, "segundo_factor.usar_respaldo", `Usó un código de respaldo. Le quedan ${await restantes(p.id)}`);
}

/* ---------- Ingreso ---------- */
async function pendiente(token: string) {
  const [x] = await bd().select({ id: t.usuarios.id, nombre: t.usuarios.nombre, organizacionId: t.ingresosPendientes.organizacionId }).from(t.ingresosPendientes)
    .innerJoin(t.usuarios, eq(t.usuarios.id, t.ingresosPendientes.usuarioId))
    .innerJoin(t.membresias, and(eq(t.membresias.usuarioId, t.usuarios.id), eq(t.membresias.organizacionId, t.ingresosPendientes.organizacionId), eq(t.membresias.activa, true)))
    .where(and(eq(t.ingresosPendientes.tokenHash, sha256(token)), gt(t.ingresosPendientes.expiraEn, new Date())));
  return x ?? null;
}
export const hayIngresoPendiente = async (token: string) => (await pendiente(token)) !== null;
export const completarIngreso = operacion("segundofactor.completarIngreso", async (token: string, entrada: unknown, ip: string): Promise<string> => {
  const vencido = () => new ErrorNoAutenticado("El ingreso venció. Vuelve a escribir tu correo y tu clave.");
  await limitar(`ip:${ip}`, 40, 15);
  const p = await pendiente(token);
  if (!p) throw vencido();
  try { await comprobar(p, entrada); } catch (e) { if (e instanceof ErrorValidacion) await anotarIntento(`ip:${ip}`); throw e; }
  return enTransaccion(async () => {
    // Quien borra la fila abre la sesión: el mismo ingreso no abre dos.
    if (!(await bd().delete(t.ingresosPendientes).where(eq(t.ingresosPendientes.tokenHash, sha256(token))).returning()).length) throw vencido();
    return abrirSesion(p, true);
  });
});

/* ---------- La propia persona ---------- */
export interface Situacion { exigido: boolean; activadoEn: Date | null; respaldos: number; nuevo: { direccion: string; secreto: string } | null }
export async function situacion(a: Actor, correo: string): Promise<Situacion> {
  const p = persona(a);
  const [o] = await bd().select({ exige: t.organizaciones.exigeSegundoFactor, demo: t.organizaciones.esDemostracion }).from(t.organizaciones).where(eq(t.organizaciones.id, p.organizacionId));
  const [f] = await bd().select().from(t.segundosFactores).where(eq(t.segundosFactores.usuarioId, p.id));
  const nuevo = f?.nuevo && f.nuevoEn! > reciente() ? descifrar(f.nuevo, p.id) : null;
  return { exigido: o!.exige, activadoEn: f?.activadoEn ?? null, respaldos: await restantes(p.id), nuevo: nuevo && { direccion: direccionTotp(nuevo, correo, o!.demo ? "SOREN (demostración)" : "SOREN"), secreto: base32(nuevo).replace(/(.{4})(?=.)/g, "$1 ") } };
}
export const preparar = operacion("segundofactor.preparar", async (a: Actor, entrada: unknown) => {
  const p = persona(a), [f] = await bd().select({ activadoEn: t.segundosFactores.activadoEn }).from(t.segundosFactores).where(eq(t.segundosFactores.usuarioId, p.id));
  // Con uno activo, solo quien puede usarlo lo cambia: una sesión ajena no basta.
  if (f?.activadoEn) await comprobar(p, entrada);
  const nuevo = { nuevo: cifrar(randomBytes(20), p.id), nuevoEn: new Date() };
  await bd().insert(t.segundosFactores).values({ usuarioId: p.id, ...nuevo }).onConflictDoUpdate({ target: t.segundosFactores.usuarioId, set: nuevo, setWhere: f?.activadoEn ? undefined : isNull(t.segundosFactores.activadoEn) });
});
async function emitirCodigos(usuarioId: string): Promise<string[]> {
  const codigos = Array.from({ length: CODIGOS }, () => base32(randomBytes(10)).slice(0, 10));
  await bd().delete(t.codigosRespaldo).where(eq(t.codigosRespaldo.usuarioId, usuarioId));
  await bd().insert(t.codigosRespaldo).values(codigos.map((c) => ({ usuarioId, huella: huellaConClave(c) })));
  return codigos.map((c) => `${c.slice(0, 5)}-${c.slice(5)}`);
}
export const activar = operacion("segundofactor.activar", async (a: Actor, entrada: unknown, tokenSesion: string): Promise<{ codigos: string[] }> => {
  const p = persona(a), { codigo } = validar(zCodigo, entrada);
  return enTransaccion(async () => {
    const [f] = await bd().select().from(t.segundosFactores).where(eq(t.segundosFactores.usuarioId, p.id)).for("update");
    if (!f?.nuevo || f.nuevoEn! < reciente()) throw new ErrorNegocio("El código QR venció. Pide uno nuevo.");
    const paso = pasoDelCodigo(descifrar(f.nuevo, p.id), codigo.replace(/\s/g, ""));
    if (paso === null) throw new ErrorValidacion({ codigo: "El código no coincide. Revisa que la hora del celular sea automática y escribe el que se ve ahora." });
    await bd().update(t.segundosFactores).set({ secreto: f.nuevo, activadoEn: new Date(), ultimoPaso: paso, nuevo: null, nuevoEn: null }).where(eq(t.segundosFactores.usuarioId, p.id));
    const codigos = await emitirCodigos(p.id);
    // Las demás sesiones se abrieron sin este factor: si alguna es ajena, aquí termina.
    await bd().update(t.sesiones).set({ conSegundoFactor: true }).where(and(eq(t.sesiones.usuarioId, p.id), eq(t.sesiones.tokenHash, sha256(tokenSesion))));
    await bd().delete(t.sesiones).where(and(eq(t.sesiones.usuarioId, p.id), ne(t.sesiones.tokenHash, sha256(tokenSesion))));
    await bd().delete(t.ingresosPendientes).where(eq(t.ingresosPendientes.usuarioId, p.id));
    await auditar(a, { accion: "segundo_factor.activar", entidad: "usuario", entidadId: p.id, resumen: f.secreto ? "Cambió el celular de su segundo factor" : "Activó su segundo factor" });
    return { codigos };
  });
});
export const renovarCodigos = operacion("segundofactor.renovarCodigos", async (a: Actor, entrada: unknown): Promise<{ codigos: string[] }> => {
  const p = persona(a);
  await comprobar(p, entrada);
  return enTransaccion(async () => {
    const [f] = await bd().select().from(t.segundosFactores).where(eq(t.segundosFactores.usuarioId, p.id)).for("update");
    if (!f?.secreto) throw new ErrorNegocio("Tu segundo factor ya no está activo.");
    const codigos = await emitirCodigos(p.id);
    await auditar(a, { accion: "segundo_factor.renovar_respaldo", entidad: "usuario", entidadId: p.id, resumen: "Generó códigos de respaldo nuevos" });
    return { codigos };
  });
});
async function quitar(usuarioId: string) {
  await bd().delete(t.codigosRespaldo).where(eq(t.codigosRespaldo.usuarioId, usuarioId));
  return (await bd().delete(t.segundosFactores).where(eq(t.segundosFactores.usuarioId, usuarioId)).returning())[0];
}
export const desactivar = operacion("segundofactor.desactivar", async (a: Actor, entrada: unknown) => {
  const p = persona(a), [o] = await bd().select({ exige: t.organizaciones.exigeSegundoFactor }).from(t.organizaciones).where(eq(t.organizaciones.id, p.organizacionId));
  if (o!.exige) throw new ErrorNegocio("La organización exige el segundo factor: no se puede desactivar.");
  await comprobar(p, entrada);
  await enTransaccion(async () => { await quitar(p.id); await auditar(a, { accion: "segundo_factor.desactivar", entidad: "usuario", entidadId: p.id, resumen: "Desactivó su segundo factor" }); });
});

/* ---------- Administración ---------- */
export const restablecer = operacion("segundofactor.restablecer", async (a: Actor, usuarioId: string) => {
  exigir(a, "configuracion.administrar");
  if (usuarioId === a.id) throw new ErrorNegocio("No puedes restablecer el tuyo: usa un código de respaldo o pídelo a otra persona que administre.");
  await enTransaccion(async () => {
    const [u] = await bd().select({ nombre: t.usuarios.nombre }).from(t.membresias).innerJoin(t.usuarios, eq(t.usuarios.id, t.membresias.usuarioId)).where(and(eq(t.membresias.organizacionId, a.organizacionId), eq(t.membresias.usuarioId, usuarioId)));
    if (!u || !(await quitar(usuarioId))) throw new ErrorNoEncontrado("El segundo factor de esa cuenta");
    await bd().delete(t.sesiones).where(eq(t.sesiones.usuarioId, usuarioId));
    await bd().delete(t.ingresosPendientes).where(eq(t.ingresosPendientes.usuarioId, usuarioId));
    await auditar(a, { accion: "segundo_factor.restablecer", entidad: "usuario", entidadId: usuarioId, resumen: `Restableció el segundo factor de ${u.nombre}` });
  });
});
export const definirExigencia = operacion("segundofactor.definirExigencia", async (a: Actor, exige: boolean) => {
  exigir(a, "configuracion.administrar");
  await enTransaccion(async () => {
    const cambio = await bd().update(t.organizaciones).set({ exigeSegundoFactor: exige }).where(and(eq(t.organizaciones.id, a.organizacionId), ne(t.organizaciones.exigeSegundoFactor, exige))).returning();
    if (cambio.length) await auditar(a, { accion: "segundo_factor.exigir", entidad: "organizacion", entidadId: a.organizacionId, resumen: exige ? "Exige segundo factor a todas las personas" : "Dejó de exigir el segundo factor" });
  });
});
export async function exigencia(a: Actor): Promise<boolean> {
  exigir(a, "configuracion.administrar");
  return (await bd().select({ exige: t.organizaciones.exigeSegundoFactor }).from(t.organizaciones).where(eq(t.organizaciones.id, a.organizacionId)))[0]!.exige;
}
export async function usuarioPorCorreo(correo: string): Promise<{ id: string; organizacionId: string } | null> {
  const [u] = await bd().select({ id: t.usuarios.id, organizacionId: t.membresias.organizacionId }).from(t.usuarios).innerJoin(t.membresias, eq(t.membresias.usuarioId, t.usuarios.id)).where(eq(sql`lower(${t.usuarios.correo})`, correo.trim().toLowerCase())).limit(1);
  return u ?? null;
}
