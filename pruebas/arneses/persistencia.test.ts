import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { nuevaOrg, presupuestoAprobado, proyectoAdjudicado } from "../escenario";
import { bd, cerrarBd } from "@/datos/conexion";
import * as t from "@/datos/esquema";
import { hoy, sumarDias } from "@/dominio/fechas";
import { adjudicar } from "@/modulos/adjudicacion";
import * as com from "@/modulos/comercial";
import { crearPropuesta, indicadores, resolverPropuesta } from "@/modulos/direccion";
import * as fin from "@/modulos/finanzas";
import type { Actor } from "@/modulos/nucleo";
import * as ops from "@/modulos/operaciones";

/** Protege: las restricciones de la base y que lo guardado sea coherente entre áreas. */
let e: Awaited<ReturnType<typeof nuevaOrg>>;
let admin: Actor;
beforeAll(async () => { e = await nuevaOrg(); admin = e.admin; });
afterAll(cerrarBd);
const cobro = (cuotaId: string, monto: string, referencia: string, mas = {}) => ({ fecha: hoy(), moneda: "CLP", origen: "Transferencia", referencia, aplicaciones: [{ cuotaId, monto }], ...mas });

describe("adjudicación", () => {
  it("un código ya usado produce un conflicto visible y no crea nada", async () => {
    const a = await presupuestoAprobado(admin), b = await presupuestoAprobado(admin);
    await adjudicar(admin, a.presupuestoId, { nombre: "Uno", tipo: "proyecto", codigo: "ID-0777" });
    await expect(adjudicar(admin, b.presupuestoId, { nombre: "Dos", tipo: "proyecto", codigo: "id-777" })).rejects.toMatchObject({ codigo: "conflicto", campos: { codigo: expect.stringContaining("Uno") } });
    expect((await com.obtenerOportunidad(admin, b.oportunidadId)).estado).toBe("pre_cierre");
  });
  it("exige presupuesto aprobado y permiso", async () => {
    const c = await com.crearCliente(admin, { nombre: "X" });
    const o = await com.crearOportunidad(admin, { clienteId: c.id, nombre: "O" });
    const p = await com.crearPresupuesto(admin, o.id, { moneda: "CLP", neto: "10", impuestoPuntos: "19", hitos: [{ descripcion: "a", porcentaje: "100" }] });
    await expect(adjudicar(admin, p.id, { nombre: "N", tipo: "proyecto" })).rejects.toThrow(/aprobado/);
    await expect(adjudicar(await e.persona("comercial"), p.id, { nombre: "N", tipo: "proyecto" })).rejects.toMatchObject({ estadoHttp: 403 });
    await expect(com.cambiarEstadoOportunidad(admin, o.id, { estado: "ganada" })).rejects.toThrow(/adjudicar/);
  });
  it("la base impide alterar un presupuesto aprobado", async () => {
    const p = await presupuestoAprobado(admin);
    await expect(bd().update(t.presupuestos).set({ neto: "1", impuesto: "0", total: "1" }).where(eq(t.presupuestos.id, p.presupuestoId))).rejects.toThrow();
  });
});

describe("dinero previsto y dinero cobrado", () => {
  it("una cuota prevista no aparece en caja ni como cobro", async () => {
    const x = await nuevaOrg();
    const p = await proyectoAdjudicado(x.admin);
    const caja = await fin.flujoCaja(x.admin, { desde: "2000-01-01", hasta: "2100-01-01" });
    expect(caja.movimientos.total).toBe(0);
    expect((await fin.resumenProyecto(x.admin, p.proyectoId)).cuotas).toEqual([{ moneda: "CLP", pactado: "119000.0000", cobrado: "0.0000", pendiente: "119000.0000" }]);
    expect((await indicadores(x.admin)).lista.find((i) => i.clave === "cobrado_mes")!.valores).toEqual(["Sin montos"]);
  });
  it("acepta cobros parciales, impide exceder el saldo y revierte al anular", async () => {
    const p = await proyectoAdjudicado(admin);
    const [c1] = (await fin.listarCuotas(admin, { proyectoId: p.proyectoId })).filas;
    const c = await fin.registrarCobro(admin, cobro(c1!.id, "20000", "T-1"));
    expect(await fin.obtenerCuota(admin, c1!.id)).toMatchObject({ pendiente: "39500" });
    await expect(fin.registrarCobro(admin, cobro(c1!.id, "39501", "T-2"))).rejects.toMatchObject({ codigo: "validacion" });
    await expect(fin.registrarCobro(admin, cobro(c1!.id, "100", "T-1"))).rejects.toMatchObject({ codigo: "conflicto" });
    await expect(fin.registrarCobro(admin, { ...cobro(c1!.id, "100", "T-3"), fecha: sumarDias(hoy(), 1) })).rejects.toMatchObject({ campos: { fecha: expect.any(String) } });
    await fin.anularCobro(admin, c.id, { motivo: "Digitado por error" });
    expect(await fin.obtenerCuota(admin, c1!.id)).toMatchObject({ pendiente: "59500" });
  });
  it("salda una cuota en UF pagada en pesos, conservando valor y fuente", async () => {
    const p = await proyectoAdjudicado(admin, { moneda: "UF", neto: "100.5" });
    const [c1] = (await fin.listarCuotas(admin, { proyectoId: p.proyectoId })).filas;
    expect(c1!.total_pactado).toBe("59.7975");
    const base = cobro(c1!.id, "2272338", "UF-1");
    await expect(fin.registrarCobro(admin, base)).rejects.toMatchObject({ campos: { "uf.valor": expect.any(String) } });
    await fin.registrarCobro(admin, { ...base, uf: { valor: "38000.55", fecha: hoy(), fuente: "Banco Central" } });
    expect(await fin.obtenerCuota(admin, c1!.id)).toMatchObject({ estado: "cobrada", pendiente: "0" });
  });
});

describe("reparto interno", () => {
  it("usa el acuerdo vigente a la fecha del cobro, sobre el neto, y separa lo que corresponde de lo liquidado", async () => {
    const p = await proyectoAdjudicado(admin);
    const [a, b] = [await fin.crearParticipante(admin, { nombre: `A${p.codigo}`, tipo: "persona" }), await fin.crearParticipante(admin, { nombre: `B${p.codigo}`, tipo: "empresa" })];
    const [c1] = (await fin.listarCuotas(admin, { proyectoId: p.proyectoId })).filas;
    await fin.registrarCobro(admin, { ...cobro(c1!.id, "59500", `L-${p.codigo}`), fecha: "2026-02-01" });
    const [fila] = (await fin.listarCobros(admin, { proyectoId: p.proyectoId })).filas;
    await expect(fin.distribuirCobro(admin, fila!.aplicacion_id)).rejects.toMatchObject({ codigo: "sin_acuerdo" });
    await expect(fin.crearAcuerdo(admin, p.proyectoId, { vigenteDesde: "2026-01-01", partes: [{ participanteId: a.id, porcentaje: "90" }] })).rejects.toMatchObject({ campos: { partes: expect.any(String) } });
    await fin.crearAcuerdo(admin, p.proyectoId, { vigenteDesde: "2026-01-01", partes: [{ participanteId: a.id, porcentaje: "40" }, { participanteId: b.id, porcentaje: "60" }] });
    await fin.crearAcuerdo(admin, p.proyectoId, { vigenteDesde: "2026-03-01", partes: [{ participanteId: a.id, porcentaje: "100" }] });
    expect((await Promise.all([1, 2, 3].map(() => fin.distribuirCobro(admin, fila!.aplicacion_id)))).filter((x) => !x.yaExistia)).toHaveLength(1);
    const partes = (await fin.listarLiquidaciones(admin, { proyectoId: p.proyectoId })).filas;
    expect(partes.map((x) => [x.corresponde, x.liquidado])).toEqual([["30000.0000", "0.0000"], ["20000.0000", "0.0000"]]);
    await fin.pagarParticipante(admin, partes[1]!.id, { fecha: "2026-02-05", monto: "15000", referencia: "P1" });
    await expect(fin.pagarParticipante(admin, partes[1]!.id, { fecha: "2026-02-05", monto: "5001", referencia: "P2" })).rejects.toMatchObject({ codigo: "validacion" });
    expect((await fin.resumenProyecto(admin, p.proyectoId)).reparto).toEqual([{ moneda: "CLP", corresponde: "50000.0000", liquidado: "15000.0000" }]);
    await expect(fin.anularCobro(admin, fila!.id, { motivo: "x" })).rejects.toMatchObject({ codigo: "cobro_distribuido" });
  });
});

describe("plan de trabajo", () => {
  it("respeta dependencias, subtareas y ciclos; el cierre exige tareas resueltas", async () => {
    const p = await proyectoAdjudicado(admin);
    const { tareas } = await ops.planDe(admin, p.proyectoId);
    const [lev, memoria] = [tareas.find((x) => x.titulo === "Levantamiento")!, tareas.find((x) => x.titulo === "Memoria")!];
    await ops.actualizarTarea(admin, memoria.id, { titulo: "Memoria", requiere: [lev.id] });
    await expect(ops.actualizarTarea(admin, lev.id, { titulo: "Levantamiento", requiere: [memoria.id] })).rejects.toMatchObject({ campos: { requiere: expect.stringContaining("ciclo") } });
    await expect(ops.cambiarEstadoTarea(admin, memoria.id, "en_curso")).rejects.toMatchObject({ codigo: "dependencia_pendiente" });
    await expect(ops.cambiarEstadoTarea(admin, lev.id, "completada")).rejects.toMatchObject({ codigo: "subtareas_abiertas" });
    await expect(ops.cambiarEstadoProyecto(admin, p.proyectoId, { estado: "terminado" })).rejects.toMatchObject({ codigo: "tareas_abiertas" });
  });
});

describe("auditoría y propuestas", () => {
  it("registra actor y fecha, y no admite cambios ni borrado", async () => {
    const p = await proyectoAdjudicado(admin);
    const [x] = await bd().select().from(t.auditoria).where(and(eq(t.auditoria.accion, "proyecto.adjudicar"), eq(t.auditoria.proyectoId, p.proyectoId)));
    expect(x).toMatchObject({ actorTipo: "usuario", actorId: admin.id, creadoEn: expect.any(Date) });
    await expect(bd().update(t.auditoria).set({ resumen: "otro" }).where(eq(t.auditoria.id, x!.id))).rejects.toThrow();
    await expect(bd().delete(t.auditoria).where(eq(t.auditoria.id, x!.id))).rejects.toThrow();
  });
  it("una propuesta de servicio no cambia nada hasta que una persona la aprueba, y se ejecuta una vez", async () => {
    const p = await proyectoAdjudicado(admin);
    const liv: Actor = { tipo: "servicio", id: null, nombre: "LIV", organizacionId: admin.organizacionId, permisos: new Set(["proyectos.leer", "proyectos.leer_todos", "propuestas.crear", "finanzas.leer"]) };
    const [q] = (await fin.listarCuotas(admin, { proyectoId: p.proyectoId })).filas;
    const prop = await crearPropuesta(liv, { tipo: "cuota.reprogramar", datos: { cuotaId: q!.id, fechaPrevista: "2026-12-01", motivo: "Atraso de obra" }, justificacion: "Correo del cliente" });
    expect((await fin.obtenerCuota(admin, q!.id)).fecha_prevista).toBe("2026-01-10");
    await expect(resolverPropuesta(liv, prop.id, { aprobar: true })).rejects.toMatchObject({ estadoHttp: 403 });
    await expect(crearPropuesta(liv, { tipo: "cobro.registrar", datos: {}, justificacion: "x" })).rejects.toMatchObject({ codigo: "validacion" });
    const r = await Promise.allSettled([resolverPropuesta(admin, prop.id, { aprobar: true }), resolverPropuesta(admin, prop.id, { aprobar: true })]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect((await fin.obtenerCuota(admin, q!.id)).fecha_prevista).toBe("2026-12-01");
  });
});
