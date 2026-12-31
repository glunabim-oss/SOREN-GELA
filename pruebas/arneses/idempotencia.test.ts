import { and, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { nuevaOrg, proyectoAdjudicado } from "../escenario";
import { bd, cerrarBd } from "@/datos/conexion";
import * as t from "@/datos/esquema";
import { hoy, sumarDias } from "@/dominio/fechas";
import { adjudicar } from "@/modulos/adjudicacion";
import * as com from "@/modulos/comercial";
import * as fin from "@/modulos/finanzas";
import type { Actor } from "@/modulos/nucleo";
import { ejecutarSiguiente, encolar, evaluarAlertas } from "@/modulos/trabajos";

/** Protege: que repetir o reintentar no duplique efectos. */
let e: Awaited<ReturnType<typeof nuevaOrg>>;
let admin: Actor;
beforeAll(async () => { e = await nuevaOrg(); admin = e.admin; });
afterAll(cerrarBd);
const contar = async (tabla: string, donde: ReturnType<typeof sql>) => Number((await bd().execute(sql`select count(*) as n from ${sql.raw(tabla)} where ${donde}`)).rows[0]!.n);
const cobro = (cuotaId: string, monto: string, referencia: string, mas = {}) => ({ fecha: hoy(), moneda: "CLP", origen: "Transferencia", referencia, aplicaciones: [{ cuotaId, monto }], ...mas });

describe("repetición", () => {
  it("crea proyecto, plan y cuotas; repetirla no duplica nada", async () => {
    const p = await proyectoAdjudicado(admin);
    const otra = await adjudicar(admin, p.presupuestoId, { nombre: "Otro nombre", tipo: "proyecto", codigo: "ID-9999" });
    expect(otra).toEqual({ proyectoId: p.proyectoId, codigo: p.codigo, yaExistia: true });
    expect(await contar("cuotas", sql`proyecto_id = ${p.proyectoId}`)).toBe(2);
    expect(await contar("tareas", sql`proyecto_id = ${p.proyectoId}`)).toBe(4);
    expect((await com.obtenerOportunidad(admin, p.oportunidadId)).estado).toBe("ganada");
  });
});

describe("automatizaciones", () => {
  it("no repite efectos, reintenta y termina en revisión manual con todo revertido", async () => {
    await bd().update(t.trabajos).set({ estado: "descartado" });
    for (let i = 0; i < 3; i++) await encolar({ tipo: "alertas.evaluar", organizacionId: admin.organizacionId, clave: "unica" });
    expect(await contar("trabajos", sql`clave_idempotencia = 'unica'`)).toBe(1);
    await bd().update(t.trabajos).set({ maxIntentos: 2 }).where(eq(t.trabajos.claveIdempotencia, "unica"));
    const falla = { "alertas.evaluar": async () => { await bd().insert(t.participantes).values({ organizacionId: admin.organizacionId, nombre: "efecto parcial" }); throw new Error("Servicio no disponible"); } };
    await ejecutarSiguiente(falla);
    expect(await ejecutarSiguiente(falla)).toBe(false); // espera antes de reintentar
    await bd().update(t.trabajos).set({ ejecutarDesde: new Date(0) }).where(eq(t.trabajos.claveIdempotencia, "unica"));
    await ejecutarSiguiente(falla);
    const [j] = await bd().select().from(t.trabajos).where(eq(t.trabajos.claveIdempotencia, "unica"));
    expect(j).toMatchObject({ estado: "revision_manual", intentos: 2, ultimoError: "Servicio no disponible" });
    expect(await contar("participantes", sql`nombre = 'efecto parcial'`)).toBe(0);
  });
  it("abre una sola alerta por cuota vencida y la cierra al cobrarla", async () => {
    const x = await nuevaOrg();
    const p = await proyectoAdjudicado(x.admin, { inicio: sumarDias(hoy(), -10) });
    await evaluarAlertas(x.org.id); await evaluarAlertas(x.org.id);
    const [q] = (await fin.listarCuotas(x.admin, { proyectoId: p.proyectoId })).filas;
    const abiertas = () => contar("alertas", sql`clave = ${`cuota:${q!.id}`} and resuelta_en is null`);
    expect(await abiertas()).toBe(1);
    await fin.registrarCobro(x.admin, cobro(q!.id, "59500", "A-1"));
    await evaluarAlertas(x.org.id);
    expect(await abiertas()).toBe(0);
  });
});
