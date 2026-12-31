import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { nuevaOrg } from "../escenario";
import { cifrar, descifrar } from "@/base/cifrado";
import { base32, codigoEn, pasoDelCodigo, pasoEn } from "@/base/totp";
import { bd, cerrarBd } from "@/datos/conexion";
import * as t from "@/datos/esquema";
import { actualizarMembresia, cambiarClave, crearUsuario, iniciarSesion, leerSesion, limpiarVencidos } from "@/modulos/identidad";
import type { Actor } from "@/modulos/nucleo";
import * as sf from "@/modulos/segundofactor";

/** Protege: que una clave robada no baste para entrar, y que nadie quede sin poder entrar ni pueda saltarse el paso. */
let e: Awaited<ReturnType<typeof nuevaOrg>>, admin: Actor;
beforeAll(async () => { e = await nuevaOrg(); admin = e.admin; });
afterAll(async () => { vi.useRealTimers(); await cerrarBd(); });

const IP = "127.0.0.1", MIN = 60_000;
const adelantar = (ms: number) => vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + ms });
const deBase32 = (s: string) => { let b = 0, v = 0; const o: number[] = []; for (const c of s.replace(/\s/g, "")) { v = (v << 5) | "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c); b += 5; if (b >= 8) { b -= 8; o.push((v >>> b) & 255); v &= (1 << b) - 1; } } return Buffer.from(o); };
const eventos = async (id: string) => (await bd().select({ a: t.auditoria.accion }).from(t.auditoria).where(eq(t.auditoria.entidadId, id))).map((x) => x.a);
async function cuenta(org = e) {
  const correo = `${randomUUID()}@prueba.test`, u = await crearUsuario(org.admin, { correo, nombre: "Persona", roles: ["colaborador"] }), clave = "una clave bien larga";
  const primera = (await leerSesion((await iniciarSesion(correo, u.claveInicial, IP)).token))!;
  await cambiarClave(primera.actor, { actual: u.claveInicial, nueva: clave, repetir: clave });
  const { token } = await iniciarSesion(correo, clave, IP);
  return { id: u.id, correo, clave, token, actor: primera.actor };
}
async function conFactor(org = e) {
  const c = await cuenta(org);
  await sf.preparar(c.actor, {});
  const secreto = deBase32((await sf.situacion(c.actor, c.correo)).nuevo!.secreto), codigo = () => codigoEn(secreto, pasoEn(Date.now()));
  const { codigos } = await sf.activar(c.actor, { codigo: codigo() }, c.token);
  adelantar(MIN);
  return { ...c, codigo, codigos, entrar: async () => (await iniciarSesion(c.correo, c.clave, IP)).token };
}

describe("código temporal", () => {
  it("coincide con los ejemplos de la norma RFC 6238", () => {
    const s = Buffer.from("12345678901234567890");
    for (const [seg, esperado] of [[59, "287082"], [1111111109, "081804"], [1111111111, "050471"], [1234567890, "005924"], [2000000000, "279037"], [20000000000, "353130"]] as const) expect(codigoEn(s, pasoEn(seg * 1000))).toBe(esperado);
    expect(base32(s)).toBe("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
  });
  it("tolera un intervalo de diferencia de reloj, no dos", () => {
    const s = Buffer.alloc(20, 7), ahora = 1_800_000_000_000, p = pasoEn(ahora);
    expect([-2, -1, 0, 1, 2].map((d) => pasoDelCodigo(s, codigoEn(s, p + d), ahora) === p + d)).toEqual([false, true, true, true, false]);
    for (const malo of ["", "12345", "1234567", "abcdef", "１２３４５６"]) expect(pasoDelCodigo(s, malo, ahora)).toBeNull();
  });
  it("el secreto cifrado no sirve en otra cuenta, alterado ni con otra clave", () => {
    const x = cifrar(Buffer.from("secreto"), "ana");
    expect(descifrar(x, "ana").toString()).toBe("secreto");
    expect(() => descifrar(x, "beto")).toThrow();
    expect(() => descifrar(x.slice(0, -2) + (x.endsWith("AA") ? "BB" : "AA"), "ana")).toThrow();
    const antes = process.env.CLAVE_SEGUNDO_FACTOR;
    process.env.CLAVE_SEGUNDO_FACTOR = "ab".repeat(32); expect(() => descifrar(x, "ana")).toThrow();
    process.env.CLAVE_SEGUNDO_FACTOR = ""; expect(() => cifrar(Buffer.from("x"), "ana")).toThrow(/CLAVE_SEGUNDO_FACTOR/);
    process.env.CLAVE_SEGUNDO_FACTOR = antes;
  });
});

describe("activación", () => {
  it("si la organización lo exige, la sesión no da acceso hasta activarlo", async () => {
    const c = await cuenta();
    expect((await leerSesion(c.token))!.pendiente).toBe("segundo_factor");
    await sf.preparar(c.actor, {});
    const { nuevo } = await sf.situacion(c.actor, c.correo), secreto = deBase32(nuevo!.secreto);
    expect(nuevo!.direccion).toContain(encodeURIComponent(c.correo));
    await expect(sf.activar(c.actor, { codigo: "000000" === codigoEn(secreto, pasoEn(Date.now())) ? "000001" : "000000" }, c.token)).rejects.toMatchObject({ codigo: "validacion" });
    expect((await leerSesion(c.token))!.pendiente).toBe("segundo_factor");
    const { codigos } = await sf.activar(c.actor, { codigo: codigoEn(secreto, pasoEn(Date.now())) }, c.token);
    expect(new Set(codigos).size).toBe(10);
    expect((await leerSesion(c.token))!.pendiente).toBeNull();
    expect((await sf.situacion(c.actor, c.correo)).nuevo).toBeNull();
  });
  it("cierra las demás sesiones: una abierta antes con la clave robada deja de servir", async () => {
    const c = await cuenta(), { token: ajena } = await iniciarSesion(c.correo, c.clave, IP);
    await sf.preparar(c.actor, {});
    await sf.activar(c.actor, { codigo: codigoEn(deBase32((await sf.situacion(c.actor, c.correo)).nuevo!.secreto), pasoEn(Date.now())) }, c.token);
    expect(await leerSesion(ajena)).toBeNull();
    expect(await leerSesion(c.token)).not.toBeNull();
  });
  it("una sesión sin el factor no vale aunque se cuele en la base, por ejemplo desde una versión anterior", async () => {
    const c = await conFactor();
    const [s] = await bd().insert(t.sesiones).values({ tokenHash: "7".repeat(64), usuarioId: c.id, organizacionId: e.org.id, expiraEn: new Date(Date.now() + MIN) }).returning();
    expect(s!.conSegundoFactor).toBe(false);
    const { sha256 } = await import("@/base/huella"), token = "colada";
    await bd().update(t.sesiones).set({ tokenHash: sha256(token) }).where(eq(t.sesiones.tokenHash, s!.tokenHash));
    expect(await leerSesion(token)).toBeNull();
  });
  it("el QR vence y no queda guardado en claro", async () => {
    const c = await cuenta();
    await sf.preparar(c.actor, {});
    const secreto = (await sf.situacion(c.actor, c.correo)).nuevo!.secreto.replace(/\s/g, "");
    const [f] = await bd().select().from(t.segundosFactores).where(eq(t.segundosFactores.usuarioId, c.id));
    expect(JSON.stringify(f)).not.toContain(secreto);
    adelantar(11 * MIN);
    expect((await sf.situacion(c.actor, c.correo)).nuevo).toBeNull();
    await expect(sf.activar(c.actor, { codigo: codigoEn(deBase32(secreto), pasoEn(Date.now())) }, c.token)).rejects.toMatchObject({ codigo: "regla_negocio" });
  });
});

describe("ingreso", () => {
  it("la clave sola no abre sesión: el paso intermedio no sirve como sesión", async () => {
    const c = await conFactor(), r = await iniciarSesion(c.correo, c.clave, IP);
    expect(r.paso).toBe("codigo");
    expect(await leerSesion(r.token)).toBeNull();
    expect(await sf.hayIngresoPendiente(r.token)).toBe(true);
    const sesion = await sf.completarIngreso(r.token, { codigo: c.codigo() }, IP);
    expect((await leerSesion(sesion))!.pendiente).toBeNull();
    await expect(sf.completarIngreso(r.token, { codigo: c.codigos[0] }, IP)).rejects.toMatchObject({ codigo: "no_autenticado" });
  });
  it("un código sirve una vez, también con dos ingresos simultáneos", async () => {
    const c = await conFactor(), [a, b] = [await c.entrar(), await c.entrar()], codigo = c.codigo();
    const r = await Promise.allSettled([sf.completarIngreso(a, { codigo }, IP), sf.completarIngreso(b, { codigo }, IP)]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    const respaldo = { codigo: c.codigos[1]!.toLowerCase().replace("-", " ") }, [d, f] = [await c.entrar(), await c.entrar()];
    const q = await Promise.allSettled([sf.completarIngreso(d, respaldo, IP), sf.completarIngreso(f, respaldo, IP)]);
    expect(q.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect((await sf.situacion(c.actor, c.correo)).respaldos).toBe(9);
    expect(await eventos(c.id)).toContain("segundo_factor.usar_respaldo");
  });
  it("adivinar códigos se corta a los cinco intentos, aunque lleguen juntos, y queda registrado", async () => {
    const c = await conFactor(), token = await c.entrar(), malo = c.codigo() === "111111" ? "222222" : "111111";
    const r = await Promise.allSettled(Array.from({ length: 12 }, () => sf.completarIngreso(token, { codigo: malo }, IP)));
    const codigos = r.map((x) => (x.status === "rejected" ? (x.reason as { codigo: string }).codigo : "entró"));
    expect(codigos).not.toContain("entró");
    expect(codigos.filter((x) => x === "validacion").length).toBeLessThanOrEqual(5);
    // Ni el código correcto pasa mientras dura el bloqueo.
    await expect(sf.completarIngreso(token, { codigo: c.codigo() }, IP)).rejects.toMatchObject({ codigo: "demasiados_intentos" });
    adelantar(16 * MIN);
    expect(await leerSesion(await sf.completarIngreso(await c.entrar(), { codigo: c.codigo() }, IP))).not.toBeNull();
    await sf.completarIngreso(await c.entrar(), { codigo: malo }, IP).catch(() => {});
    expect(await eventos(c.id)).toContain("segundo_factor.rechazar");
  });
  it("vence, y se anula al desactivar la cuenta o cambiar la clave", async () => {
    const c = await conFactor(), vencido = await c.entrar();
    adelantar(11 * MIN);
    await expect(sf.completarIngreso(vencido, { codigo: c.codigo() }, IP)).rejects.toMatchObject({ codigo: "no_autenticado" });
    await limpiarVencidos();
    expect(await bd().$count(t.ingresosPendientes, eq(t.ingresosPendientes.usuarioId, c.id))).toBe(0);
    const previo = await c.entrar();
    await cambiarClave(c.actor, { actual: c.clave, nueva: "otra clave bien larga", repetir: "otra clave bien larga" });
    expect(await sf.hayIngresoPendiente(previo)).toBe(false);
    const { token } = await iniciarSesion(c.correo, "otra clave bien larga", IP);
    await actualizarMembresia(admin, { usuarioId: c.id, roles: ["colaborador"], activa: false });
    await expect(sf.completarIngreso(token, { codigo: c.codigo() }, IP)).rejects.toMatchObject({ codigo: "no_autenticado" });
  });
});

describe("cambiar y recuperar", () => {
  it("una sesión abierta no basta para cambiar el celular; el anterior sirve hasta confirmar", async () => {
    const c = await conFactor();
    await expect(sf.preparar(c.actor, {})).rejects.toMatchObject({ codigo: "validacion" });
    await expect(sf.renovarCodigos(c.actor, { codigo: "AAAAA-AAAAA" })).rejects.toMatchObject({ codigo: "validacion" });
    await sf.preparar(c.actor, { codigo: c.codigos[0] });
    expect(await leerSesion(await sf.completarIngreso(await c.entrar(), { codigo: c.codigo() }, IP))).not.toBeNull();
    const nuevo = deBase32((await sf.situacion(c.actor, c.correo)).nuevo!.secreto);
    const { codigos } = await sf.activar(c.actor, { codigo: codigoEn(nuevo, pasoEn(Date.now())) }, c.token);
    adelantar(MIN);
    await expect(sf.completarIngreso(await c.entrar(), { codigo: c.codigo() }, IP)).rejects.toMatchObject({ codigo: "validacion" });
    await expect(sf.completarIngreso(await c.entrar(), { codigo: c.codigos[2] }, IP)).rejects.toMatchObject({ codigo: "validacion" });
    expect(await leerSesion(await sf.completarIngreso(await c.entrar(), { codigo: codigos[0] }, IP))).not.toBeNull();
  });
  it("solo se desactiva si la organización no lo exige, y con un código", async () => {
    const o = await nuevaOrg(), c = await conFactor(o);
    await expect(sf.desactivar(c.actor, { codigo: c.codigo() })).rejects.toMatchObject({ codigo: "regla_negocio" });
    await expect(sf.definirExigencia(c.actor, false)).rejects.toMatchObject({ estadoHttp: 403 });
    await sf.definirExigencia(o.admin, false); await sf.definirExigencia(o.admin, false);
    expect((await eventos(o.org.id)).filter((x) => x === "segundo_factor.exigir")).toHaveLength(1);
    // Dejar de exigirlo no debilita a quien ya lo usa.
    expect((await iniciarSesion(c.correo, c.clave, IP)).paso).toBe("codigo");
    await sf.desactivar(c.actor, { codigo: c.codigo() });
    const r = await iniciarSesion(c.correo, c.clave, IP);
    expect([r.paso, (await leerSesion(r.token))!.pendiente]).toEqual(["listo", null]);
    await sf.definirExigencia(o.admin, true);
    expect((await leerSesion(r.token))!.pendiente).toBe("segundo_factor");
  });
  it("lo restablece quien administra, nunca a sí mismo ni en otra organización", async () => {
    const c = await conFactor(), sesion = await sf.completarIngreso(await c.entrar(), { codigo: c.codigo() }, IP), otra = await nuevaOrg();
    await expect(sf.restablecer(c.actor, c.id)).rejects.toMatchObject({ estadoHttp: 403 });
    await expect(sf.restablecer(otra.admin, c.id)).rejects.toMatchObject({ codigo: "no_encontrado" });
    await expect(sf.restablecer(admin, admin.id!)).rejects.toMatchObject({ codigo: "regla_negocio" });
    await sf.restablecer(admin, c.id);
    expect(await leerSesion(sesion)).toBeNull();
    const r = await iniciarSesion(c.correo, c.clave, IP);
    expect([r.paso, (await leerSesion(r.token))!.pendiente]).toEqual(["listo", "segundo_factor"]);
    expect(await bd().$count(t.codigosRespaldo, eq(t.codigosRespaldo.usuarioId, c.id))).toBe(0);
    await expect(sf.restablecer(admin, c.id)).rejects.toMatchObject({ codigo: "no_encontrado" });
  });
  it("la base rechaza un factor activo sin secreto", async () => {
    const c = await cuenta();
    await expect(bd().execute(sql`insert into segundos_factores (usuario_id, activado_en) values (${c.id}, now())`)).rejects.toThrow();
  });
});
