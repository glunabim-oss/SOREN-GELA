import { sql } from "drizzle-orm";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { cerrarBd } from "@/datos/conexion";
import { aTexto, aUnidades } from "@/dominio/dinero";
import { hoy } from "@/dominio/fechas";
import { adjudicar } from "@/modulos/adjudicacion";
import { crearPropuesta, listarActividad } from "@/modulos/direccion";
import { subirArchivo } from "@/modulos/documentos";
import { historialDe } from "@/modulos/elementos";
import * as fin from "@/modulos/finanzas";
import { filas, type Actor } from "@/modulos/nucleo";
import * as ops from "@/modulos/operaciones";
import { nuevaOrg, presupuestoAprobado, proyectoAdjudicado } from "../escenario";

/** Cada prueba reproduce un hallazgo de la auditoría del commit 9a4dd15. Todas fallaban sobre ese código. */
let e: Awaited<ReturnType<typeof nuevaOrg>>, admin: Actor;
beforeAll(async () => { e = await nuevaOrg(); admin = e.admin; });
afterAll(cerrarBd);
const pdf = { nombre: "x.pdf", tipoMime: "application/pdf", datos: Buffer.from("x") };
const cuotasDe = async (proyectoId: string) => (await fin.listarCuotas(admin, { proyectoId })).filas;
const cobrar = (referencia: string, aplicaciones: { cuotaId: string; monto: string }[], fecha = hoy()) => fin.registrarCobro(admin, { fecha, moneda: "CLP", origen: "Transferencia", referencia, aplicaciones });

describe("H2 · la auditoría no revela datos financieros a quien no ve Finanzas", () => {
  it("oculta respaldos, propuestas y cuotas en la actividad y en el historial del proyecto", async () => {
    const p = await proyectoAdjudicado(admin), [q] = await cuotasDe(p.proyectoId);
    await subirArchivo(admin, { titulo: "CARTOLA-SECRETA", ambito: "finanzas", proyectoId: p.proyectoId }, pdf);
    await crearPropuesta(admin, { tipo: "cuota.reprogramar", datos: { cuotaId: q!.id, fechaPrevista: "2026-12-01", motivo: "MOTIVO-SECRETO" }, justificacion: "JUSTIFICACION-SECRETA" });
    await cobrar(`H2-${p.codigo}`, [{ cuotaId: q!.id, monto: "1000" }]);
    const col = await e.persona("colaborador");
    await ops.modificarEquipo(admin, p.proyectoId, { usuarioId: col.id });
    for (const actor of [col, await e.persona("operaciones")]) {
      const visto = JSON.stringify([(await listarActividad(actor, { proyectoId: p.proyectoId, porPagina: 100 })).filas, await historialDe(actor, "proyecto", p.proyectoId)]);
      expect(visto).not.toMatch(/SECRET|cuota|cobro|119000/i);
      expect(visto).toContain("Adjudicó");
    }
    const financiero = JSON.stringify((await listarActividad(await e.persona("finanzas"), { proyectoId: p.proyectoId, porPagina: 100 })).filas);
    expect(financiero).toContain("CARTOLA-SECRETA");
    expect(financiero).toContain("JUSTIFICACION-SECRETA");
  });
});

describe("H3 · un cobro que paga varios proyectos se atribuye a cada uno en caja", () => {
  it("cada proyecto recibe su parte y el total no cambia", async () => {
    const x = await nuevaOrg();
    const uno = await proyectoAdjudicado(x.admin), base = await presupuestoAprobado(x.admin, { cliente: uno.clienteId });
    const dos = await adjudicar(x.admin, base.presupuestoId, { nombre: "Segundo", tipo: "proyecto" });
    const [q1] = (await fin.listarCuotas(x.admin, { proyectoId: uno.proyectoId })).filas, [q2] = (await fin.listarCuotas(x.admin, { proyectoId: dos.proyectoId })).filas;
    await fin.registrarCobro(x.admin, { fecha: hoy(), moneda: "CLP", origen: "Transferencia", referencia: "MULTI", aplicaciones: [{ cuotaId: q1!.id, monto: "40000" }, { cuotaId: q2!.id, monto: "7000" }] });
    const caja = await fin.flujoCaja(x.admin, { desde: "2000-01-01", hasta: "2100-01-01" });
    expect(Object.fromEntries(caja.movimientos.filas.map((m) => [m.proyecto_id, m.importe]))).toEqual({ [uno.proyectoId]: "40000.0000", [dos.proyectoId]: "7000.0000" });
    expect(caja.totales).toMatchObject([{ moneda: "CLP", ingresos: "47000.0000" }]);
  });
  it("anularlo queda registrado en todos los proyectos que tocaba", async () => {
    const uno = await proyectoAdjudicado(admin), base = await presupuestoAprobado(admin, { cliente: uno.clienteId });
    const dos = await adjudicar(admin, base.presupuestoId, { nombre: "Segundo", tipo: "proyecto" });
    const c = await cobrar(`AN-${uno.codigo}`, [{ cuotaId: (await cuotasDe(uno.proyectoId))[0]!.id, monto: "100" }, { cuotaId: (await cuotasDe(dos.proyectoId))[0]!.id, monto: "200" }]);
    await fin.anularCobro(admin, c.id, { motivo: "Error" });
    const r = await filas<{ proyecto_id: string }>(sql`select proyecto_id from auditoria where accion = 'cobro.anular' and entidad_id = ${c.id}`);
    expect(r.map((f) => f.proyecto_id).sort()).toEqual([uno.proyectoId, dos.proyectoId].sort());
  });
});

describe("H4 · los cobros parciales de una cuota distribuyen exactamente su neto", () => {
  const PARCIALES = ["19833", "19833", "19834"];
  it.each([[[0, 1, 2]], [[2, 0, 1]]])("suma el neto pactado sin importar el orden de distribución %j", async (orden) => {
    const p = await proyectoAdjudicado(admin), [q] = await cuotasDe(p.proyectoId);
    const socios = await Promise.all(["33.3333", "33.3333", "33.3334"].map(async (porcentaje, i) => ({ participanteId: (await fin.crearParticipante(admin, { nombre: `S${i}-${p.codigo}`, tipo: "persona" })).id, porcentaje })));
    await fin.crearAcuerdo(admin, p.proyectoId, { vigenteDesde: "2026-01-01", partes: socios });
    for (const [i, monto] of PARCIALES.entries()) await cobrar(`P${i}-${p.codigo}`, [{ cuotaId: q!.id, monto }], "2026-02-01");
    const cobros = (await fin.listarCobros(admin, { proyectoId: p.proyectoId })).filas.sort((a, b) => a.referencia.localeCompare(b.referencia));
    for (const i of orden) await fin.distribuirCobro(admin, cobros[i]!.aplicacion_id);
    const partes = (await fin.listarLiquidaciones(admin, { proyectoId: p.proyectoId, porPagina: 100 })).filas;
    const sumar = (v: string[]) => aTexto(v.reduce((s, x) => s + aUnidades(x), 0n));
    expect(sumar([...new Map(partes.map((x) => [x.liquidacion_id, x.base_neta])).values()])).toBe("50000");
    expect(sumar(partes.map((x) => x.corresponde))).toBe("50000");
    const porSocio = Object.values(Object.groupBy(partes, (x) => x.participante)).map((g) => Number(sumar(g!.map((x) => x.corresponde))));
    for (const s of porSocio) expect(Math.abs(s - 50000 / 3)).toBeLessThan(1);
  });
  it("simultáneas también cuadran", async () => {
    const p = await proyectoAdjudicado(admin), [q] = await cuotasDe(p.proyectoId);
    const socio = await fin.crearParticipante(admin, { nombre: `Z-${p.codigo}`, tipo: "persona" });
    await fin.crearAcuerdo(admin, p.proyectoId, { vigenteDesde: "2026-01-01", partes: [{ participanteId: socio.id, porcentaje: "100" }] });
    for (const [i, monto] of PARCIALES.entries()) await cobrar(`Q${i}-${p.codigo}`, [{ cuotaId: q!.id, monto }], "2026-02-01");
    await Promise.all((await fin.listarCobros(admin, { proyectoId: p.proyectoId })).filas.map((c) => fin.distribuirCobro(admin, c.aplicacion_id)));
    expect((await fin.resumenProyecto(admin, p.proyectoId)).reparto).toMatchObject([{ corresponde: "50000.0000" }]);
  });
});

describe("H5 · cerrar un proyecto y modificar su plan se coordinan", () => {
  /** Mantiene abierto un cierre en otra conexión mientras se intenta cada operación; después lo confirma. */
  async function duranteUnCierre(proyectoId: string, operacion: () => Promise<unknown>) {
    const c = new pg.Client({ connectionString: process.env.DATABASE_URL }); await c.connect();
    try {
      await c.query("begin");
      await c.query("select 1 from proyectos where id = $1 for update", [proyectoId]);
      const r = operacion().then(() => "aceptada", (x: Error) => x.message);
      await new Promise((ok) => setTimeout(ok, 250));
      await c.query("update proyectos set estado = 'terminado' where id = $1", [proyectoId]);
      await c.query("commit");
      return await r;
    } finally { await c.end(); }
  }
  it("ninguna escritura del plan entra en un proyecto que se está cerrando", async () => {
    const preparar = async () => { const p = await proyectoAdjudicado(admin); return { p, ...(await ops.planDe(admin, p.proyectoId)), entregable: (await ops.entregablesDe(admin, p.proyectoId))[0]! }; };
    const casos: [string, (x: Awaited<ReturnType<typeof preparar>>) => Promise<unknown>][] = [
      ["crear tarea", (x) => ops.crearTarea(admin, { proyectoId: x.p.proyectoId, titulo: "Tardía" })],
      ["editar tarea", (x) => ops.actualizarTarea(admin, x.tareas[0]!.id, { titulo: "Cambio" }, true)],
      ["mover tarea", (x) => ops.cambiarEstadoTarea(admin, x.tareas.find((t) => t.titulo === "Memoria")!.id, "en_curso")],
      ["cambiar fase", (x) => ops.cambiarFase(admin, x.p.proyectoId, x.fases[1]!.id)],
      ["crear fase", (x) => ops.crearFase(admin, x.p.proyectoId, { nombre: "Extra" })],
      ["crear hito", (x) => ops.crearHito(admin, x.p.proyectoId, { nombre: "Hito", fecha: "2026-05-01" })],
      ["crear entregable", (x) => ops.crearEntregable(admin, x.p.proyectoId, { nombre: "Plano" })],
      ["editar entregable", (x) => ops.actualizarEntregable(admin, x.entregable.id, { nombre: "Otro" })],
      ["revisar entregable", (x) => ops.revisarEntregable(admin, x.entregable.id, { estado: "en_revision" })],
    ];
    const resultados: Record<string, string> = {};
    for (const [nombre, f] of casos) { const x = await preparar(); resultados[nombre] = await duranteUnCierre(x.p.proyectoId, () => f(x)); }
    for (const [nombre, r] of Object.entries(resultados)) expect(`${nombre}: ${r}`).toMatch(/terminado/);
  });
});
