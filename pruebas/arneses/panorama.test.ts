import { and, asc, eq, isNull } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { nuevaOrg, proyectoAdjudicado } from "../escenario";
import { bd, cerrarBd } from "@/datos/conexion";
import * as t from "@/datos/esquema";
import { abreviar } from "@/dominio/dinero";
import { hoy, sumarDias } from "@/dominio/fechas";
import { listarCuotas, registrarCobro } from "@/modulos/finanzas";
import type { Actor } from "@/modulos/nucleo";
import { actualizarProyecto, cambiarEstadoProyecto, cambiarFase, proyectosEnObra } from "@/modulos/operaciones";
import { cobrosYReparto, edificio, flujoDelDinero, paneles } from "@/modulos/panorama";

/** Protege: que el edificio y la obra digan lo que dicen los registros, sin adelantar previstos ni mostrar un área a quien no la ve. */
let e: Awaited<ReturnType<typeof nuevaOrg>>, admin: Actor;
beforeAll(async () => { e = await nuevaOrg(); admin = e.admin; });
afterAll(cerrarBd);
const enObra = async (a: Actor, id: string) => (await proyectosEnObra(a)).find((p) => p.id === id)!;
const principales = (id: string) => bd().select().from(t.tareas).where(and(eq(t.tareas.proyectoId, id), isNull(t.tareas.padreId))).orderBy(asc(t.tareas.orden));

describe("la obra", () => {
  it("cuenta el avance de cada fase con sus tareas principales, sin subtareas ni canceladas", async () => {
    const { proyectoId: id } = await proyectoAdjudicado(admin, { inicio: hoy() }), [a, b] = await principales(id);
    await bd().update(t.tareas).set({ estado: "completada", completadaEn: new Date() }).where(eq(t.tareas.id, a!.id));
    expect((await enObra(admin, id)).fases.map((f) => [f.nombre, f.completadas, f.total])).toEqual([["Análisis", 1, 2], ["Detalle", 0, 1]]);
    await bd().update(t.tareas).set({ estado: "cancelada" }).where(eq(t.tareas.id, b!.id));
    expect((await enObra(admin, id)).fases[0]).toMatchObject({ completadas: 1, total: 1 });
  });
  it("marca atraso por una tarea o por el término, y nunca en un proyecto congelado", async () => {
    const { proyectoId: id } = await proyectoAdjudicado(admin, { inicio: hoy() });
    expect((await enObra(admin, id)).atraso).toBe(false);
    await bd().update(t.proyectos).set({ terminoPrevisto: sumarDias(hoy(), -1) }).where(eq(t.proyectos.id, id));
    expect((await enObra(admin, id)).atraso).toBe(true);
    await bd().update(t.proyectos).set({ terminoPrevisto: null }).where(eq(t.proyectos.id, id));
    await bd().update(t.tareas).set({ vence: sumarDias(hoy(), -2) }).where(eq(t.tareas.id, (await principales(id))[0]!.id));
    expect(await enObra(admin, id)).toMatchObject({ atraso: true, atrasadas: 1 });
    await cambiarEstadoProyecto(admin, id, { estado: "congelado", motivo: "Espera del cliente" });
    expect(await enObra(admin, id)).toMatchObject({ atraso: false, estado_motivo: "Espera del cliente" });
  });
  it("la entrada, los paneles y la obra leen la misma fase", async () => {
    const otra = await nuevaOrg(), { proyectoId: id } = await proyectoAdjudicado(otra.admin, { inicio: hoy() }), fases = (await enObra(otra.admin, id)).fases;
    await cambiarFase(otra.admin, id, fases[1]!.id);
    expect((await enObra(otra.admin, id)).fase_actual_id).toBe(fases[1]!.id);
    expect((await edificio(otra.admin)).operaciones).toMatchObject({ enObra: 1, congelados: 0 });
    expect((await paneles(otra.admin)).operaciones).toMatchObject({ enObra: 1, fases: [{ nombre: fases[1]!.nombre, n: 1 }] });
  });
  it("solo muestra a cada persona sus proyectos", async () => {
    const otra = await nuevaOrg(), persona = await otra.persona("colaborador"), suyo = await proyectoAdjudicado(otra.admin), ajeno = await proyectoAdjudicado(otra.admin);
    await actualizarProyecto(otra.admin, suyo.proyectoId, { responsableId: persona.id }, true);
    expect((await proyectosEnObra(persona)).map((p) => p.id)).toEqual([suyo.proyectoId]);
    expect((await edificio(persona)).operaciones!.enObra).toBe(1);
    expect(await enObra(admin, ajeno.proyectoId)).toBeUndefined();
    await expect(proyectosEnObra(await otra.persona("soporte"))).rejects.toMatchObject({ codigo: "sin_permiso" });
  });
});

describe("el edificio", () => {
  it("un área sin permiso no viaja, ni vacía", async () => {
    const colaborador = await edificio(await e.persona("colaborador"));
    expect(colaborador).toMatchObject({ comercial: undefined, finanzas: undefined, direccion: undefined });
    expect(JSON.stringify(colaborador)).not.toMatch(/\$|UF|neto|vencido/);
    expect((await edificio(await e.persona("comercial"))).finanzas).toBeUndefined();
    expect(Object.values(await edificio(admin)).every(Boolean)).toBe(true);
  });
  it("una cuota pactada no aparece como dinero recibido hasta que hay un cobro", async () => {
    const otra = await nuevaOrg(), { proyectoId } = await proyectoAdjudicado(otra.admin, { inicio: hoy() });
    expect((await edificio(otra.admin)).finanzas).toMatchObject({ cobrado: [], porDistribuir: 0 });
    const cuota = (await listarCuotas(otra.admin, { proyectoId })).filas[0]!;
    await registrarCobro(otra.admin, { fecha: hoy(), moneda: "CLP", origen: "Transferencia", referencia: "P-1", aplicaciones: [{ cuotaId: cuota.id, monto: "10000" }] });
    expect((await edificio(otra.admin)).finanzas).toMatchObject({ cobrado: ["$ 10.000"], porDistribuir: 1 });
    const c = await cobrosYReparto(otra.admin);
    expect(c.monedas[0]).toMatchObject({ cobrado: "$ 10.000", cobradas: 0 });
    expect(c.reparto).toEqual([]);
  });
  it("las monedas no se suman entre sí", async () => {
    const otra = await nuevaOrg();
    await proyectoAdjudicado(otra.admin, { inicio: hoy() });
    await proyectoAdjudicado(otra.admin, { inicio: hoy(), moneda: "UF", neto: "200" });
    const f = (await edificio(otra.admin)).finanzas!;
    expect(f.porCobrar).toHaveLength(2);
    expect(f.porCobrar.some((x) => x.startsWith("UF"))).toBe(true);
    expect((await cobrosYReparto(otra.admin)).monedas.map((x) => x.moneda).sort()).toEqual(["CLP", "UF"]);
    expect((await flujoDelDinero(otra.admin))!.otras).toHaveLength(1);
  });
  it("abrevia sin coma flotante y redondea igual que el resto", () => {
    expect(abreviar("91349999", "CLP")).toBe("$ 91,3 M");
    expect(abreviar("91350000", "CLP")).toBe("$ 91,4 M");
    expect(abreviar("999999", "CLP")).toBe("$ 999.999");
    expect(abreviar("1234.5", "UF")).toBe("UF 1.235");
    expect(abreviar("-2500000", "CLP")).toBe("$ −2,5 M");
  });
});
