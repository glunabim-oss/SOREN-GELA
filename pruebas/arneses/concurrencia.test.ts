import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { nuevaOrg, presupuestoAprobado, proyectoAdjudicado } from "../escenario";
import { bd, cerrarBd } from "@/datos/conexion";
import { hoy } from "@/dominio/fechas";
import { adjudicar, planificarProyecto } from "@/modulos/adjudicacion";
import * as fin from "@/modulos/finanzas";
import type { Actor } from "@/modulos/nucleo";
import * as ops from "@/modulos/operaciones";

/** Protege: que dos operaciones a la vez no rompan una regla. */
let e: Awaited<ReturnType<typeof nuevaOrg>>;
let admin: Actor;
beforeAll(async () => { e = await nuevaOrg(); admin = e.admin; });
afterAll(cerrarBd);
const contar = async (tabla: string, donde: ReturnType<typeof sql>) => Number((await bd().execute(sql`select count(*) as n from ${sql.raw(tabla)} where ${donde}`)).rows[0]!.n);
const cobro = (cuotaId: string, monto: string, referencia: string, mas = {}) => ({ fecha: hoy(), moneda: "CLP", origen: "Transferencia", referencia, aplicaciones: [{ cuotaId, monto }], ...mas });

describe("operaciones simultáneas", () => {
  it("resiste ocho adjudicaciones simultáneas", async () => {
    const p = await presupuestoAprobado(admin);
    const r = await Promise.all(Array.from({ length: 8 }, () => adjudicar(admin, p.presupuestoId, { nombre: "Simultáneo", tipo: "proyecto" })));
    expect(new Set(r.map((x) => x.proyectoId)).size).toBe(1);
    expect(r.filter((x) => !x.yaExistia)).toHaveLength(1);
    expect(await contar("cuotas", sql`presupuesto_id = ${p.presupuestoId}`)).toBe(2);
  });
  it("dos cobros simultáneos no superan la cuota", async () => {
    const p = await proyectoAdjudicado(admin);
    const [c1] = (await fin.listarCuotas(admin, { proyectoId: p.proyectoId })).filas;
    const r = await Promise.allSettled([1, 2, 3].map((i) => fin.registrarCobro(admin, cobro(c1!.id, "59500", `S-${p.codigo}-${i}`))));
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect(await fin.obtenerCuota(admin, c1!.id)).toMatchObject({ estado: "cobrada", pendiente: "0" });
  });
});

describe("plantilla aplicada después de crear el proyecto", () => {
  it("planifica una sola vez aunque se pida en paralelo", async () => {
    const { admin } = await nuevaOrg();
    const b = await presupuestoAprobado(admin);
    const v = await ops.guardarPlantilla(admin, { nombre: "Tardía", contenido: [{ nombre: "Única", tareas: [{ titulo: "Levantar", dias: 3 }] }] });
    const { proyectoId } = await adjudicar(admin, b.presupuestoId, { nombre: "Sin plan", tipo: "proyecto", inicio: "2026-03-02" });
    const r = await Promise.allSettled([1, 2, 3].map(() => planificarProyecto(admin, proyectoId, { plantillaVersionId: v.id, inicio: "2026-03-02" })));
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    const plan = await ops.planDe(admin, proyectoId);
    expect(plan.fases).toHaveLength(1);
    expect(plan.tareas.map((x) => x.vence)).toEqual(["2026-03-05"]);
  });
});
