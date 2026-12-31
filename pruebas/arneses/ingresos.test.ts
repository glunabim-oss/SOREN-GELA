import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { nuevaOrg, proyectoAdjudicado } from "../escenario";
import { bd, cerrarBd } from "@/datos/conexion";
import * as t from "@/datos/esquema";
import { hoy } from "@/dominio/fechas";
import { clientesParaProyecto, crearProyecto } from "@/modulos/adjudicacion";
import { crearCliente } from "@/modulos/comercial";
import { crearAcuerdo, crearCuota, crearParticipante, distribuirCobro, listarCobros, listarCuotas, listarLiquidaciones, registrarCobro, pagarParticipante } from "@/modulos/finanzas";
import type { Actor } from "@/modulos/nucleo";
import { cobrosYReparto, flujoDelDinero, liquidacionesPorProyecto, registroDeCodigos } from "@/modulos/panorama";

/** Protege: lo que se ingresa sin pasar por un presupuesto, y que Dirección y Finanzas lo cuenten donde corresponde. */
let e: Awaited<ReturnType<typeof nuevaOrg>>, admin: Actor, clienteId: string;
beforeAll(async () => { e = await nuevaOrg(); admin = e.admin; clienteId = (await crearCliente(admin, { nombre: "Cliente directo" })).id; });
afterAll(cerrarBd);
const directo = (a: Actor, x: object = {}) => crearProyecto(a, { nombre: "Proyecto en marcha", clienteId, tipo: "proyecto", inicio: hoy(), ...x });
const cuota = (proyectoId: string, x: object = {}) => ({ proyectoId, descripcion: "Adicional", moneda: "CLP", neto: "100000", impuestoPuntos: "19", fechaPrevista: hoy(), ...x });

describe("proyecto ingresado directamente", () => {
  it("rechaza un ID en uso aunque esté escrito de otra forma, y no deja nada a medias", async () => {
    const { codigo } = await directo(admin, { codigo: "ID-0700" });
    expect(codigo).toBe("ID-0700");
    await expect(directo(admin, { codigo: "id 0700" })).rejects.toMatchObject({ codigo: "conflicto" });
    expect(await bd().select().from(t.proyectos).where(eq(t.proyectos.organizacionId, admin.organizacionId))).toHaveLength(1);
  });
  it("dos ingresos simultáneos con el mismo ID crean un solo proyecto", async () => {
    const r = await Promise.allSettled([1, 2, 3].map(() => directo(admin, { codigo: "ID-0710" })));
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    for (const x of r) if (x.status === "rejected") expect(x.reason).toMatchObject({ codigo: "conflicto" });
  });
  it("sin ID recibe uno libre, y queda en la auditoría quién lo ingresó", async () => {
    const [a, b] = await Promise.all([directo(admin), directo(admin)]);
    expect(a.codigo).not.toBe(b.codigo);
    const [x] = await bd().select().from(t.auditoria).where(and(eq(t.auditoria.entidadId, a.proyectoId), eq(t.auditoria.accion, "proyecto.crear")));
    expect(x).toMatchObject({ actorId: admin.id });
  });
  it("exige permiso y un cliente de la misma organización", async () => {
    const otra = await nuevaOrg(), operaciones = await e.persona("operaciones");
    await expect(directo(otra.admin)).rejects.toMatchObject({ codigo: "no_encontrado" });
    await expect(directo(await e.persona("finanzas"))).rejects.toMatchObject({ codigo: "sin_permiso" });
    await expect(directo(operaciones)).resolves.toBeTruthy();
    // Operaciones elige al cliente por su nombre, sin ver su ficha comercial.
    expect(Object.keys((await clientesParaProyecto(operaciones))[0]!).sort()).toEqual(["id", "nombre"]);
  });
});

describe("cuota agregada a mano", () => {
  it("es una previsión: suma a lo por cobrar y nunca a lo cobrado", async () => {
    const otra = await nuevaOrg(), { proyectoId } = await proyectoAdjudicado(otra.admin, { inicio: hoy() });
    const antes = (await flujoDelDinero(otra.admin))!.nodos;
    expect(antes.directo).toBeUndefined();
    const q = await crearCuota(otra.admin, cuota(proyectoId));
    expect(q.numero).toBe(3);
    expect((await listarCuotas(otra.admin, { proyectoId })).filas.find((x) => x.id === q.id)).toMatchObject({ pendiente: "119000" });
    const f = (await flujoDelDinero(otra.admin))!.nodos;
    expect(f.directo!.texto).toBe("$ 100.000");
    expect(f.cuotas!.texto).toBe("$ 200.000");
    expect(f.cobrado!.valor).toBe(0);
    expect(f.sin_cuota).toBeUndefined();
  });
  it("numera sin repetir cuando dos personas agregan a la vez, y exige permiso", async () => {
    const { proyectoId } = await directo(admin);
    const r = await Promise.all([1, 2, 3].map(() => crearCuota(admin, cuota(proyectoId))));
    expect(r.map((x) => x.numero).sort()).toEqual([1, 2, 3]);
    await expect(crearCuota(await e.persona("operaciones"), cuota(proyectoId))).rejects.toMatchObject({ codigo: "sin_permiso" });
    await expect(crearCuota((await nuevaOrg()).admin, cuota(proyectoId))).rejects.toMatchObject({ codigo: "no_encontrado" });
  });
});

describe("del cobro al reparto", () => {
  it("cada peso aparece una sola vez: sin repartir, por liquidar o liquidado", async () => {
    const otra = await nuevaOrg(), a = otra.admin, { proyectoId } = await proyectoAdjudicado(a, { inicio: hoy() });
    const [x, y] = await Promise.all(["Socio uno", "Socio dos"].map((nombre) => crearParticipante(a, { nombre, tipo: "persona" })));
    await crearAcuerdo(a, proyectoId, { vigenteDesde: "2020-01-01", partes: [{ participanteId: x!.id, porcentaje: "60" }, { participanteId: y!.id, porcentaje: "40" }] });
    const [q] = (await listarCuotas(a, { proyectoId })).filas;
    await registrarCobro(a, { fecha: hoy(), moneda: "CLP", origen: "Transferencia", referencia: "R-1", aplicaciones: [{ cuotaId: q!.id, monto: "59500" }] });
    let n = (await flujoDelDinero(a))!.nodos;
    expect([n.cobrado!.texto, n.sin_repartir!.texto, n.por_liquidar]).toEqual(["$ 50.000", "$ 50.000", undefined]);
    await distribuirCobro(a, (await listarCobros(a, { proyectoId })).filas[0]!.aplicacion_id);
    n = (await flujoDelDinero(a))!.nodos;
    expect([n.sin_repartir, n.por_liquidar!.texto, n.liquidado]).toEqual([undefined, "$ 50.000", undefined]);
    const parte = (await listarLiquidaciones(a, { pendientes: true })).filas.find((p) => p.participante_id === x!.id)!;
    await pagarParticipante(a, parte.id, { fecha: hoy(), monto: "30000", referencia: "L-1" });
    n = (await flujoDelDinero(a))!.nodos;
    expect([n.por_liquidar!.texto, n.liquidado!.texto]).toEqual(["$ 20.000", "$ 30.000"]);
    expect((await cobrosYReparto(a)).reparto[0]!.partes.map((p) => [p.participante, p.liquidado, p.debe])).toEqual([["Socio uno", "$ 30.000", false], ["Socio dos", "$ 0", true]]);
    const [l] = await liquidacionesPorProyecto(a);
    expect(l).toMatchObject({ proyecto_id: proyectoId, cobrado: "59500.0000", corresponde: "50000.0000", liquidado: "30000.0000" });
    expect(l!.partes).toHaveLength(2);
  });
  it("Operaciones y Comercial no ven dinero de Dirección ni liquidaciones", async () => {
    for (const rol of ["operaciones", "comercial", "colaborador"] as const) {
      const p = await e.persona(rol);
      await expect(flujoDelDinero(p)).rejects.toMatchObject({ codigo: "sin_permiso" });
      await expect(cobrosYReparto(p)).rejects.toMatchObject({ codigo: "sin_permiso" });
      await expect(liquidacionesPorProyecto(p)).rejects.toMatchObject({ codigo: "sin_permiso" });
      await expect(registroDeCodigos(p)).rejects.toMatchObject({ codigo: "sin_permiso" });
    }
  });
  it("el registro de ID anuncia el mismo código que después se asigna", async () => {
    const otra = await nuevaOrg(), c = (await crearCliente(otra.admin, { nombre: "Uno" })).id;
    await directo(otra.admin, { clienteId: c, codigo: "PROY-X" });
    const antes = await registroDeCodigos(otra.admin), { codigo } = await directo(otra.admin, { clienteId: c });
    expect(antes.series[0]!.siguiente).toBe(codigo);
    expect(antes.fuera.map((x) => x.codigo)).toEqual(["PROY-X"]);
    expect((await registroDeCodigos(otra.admin)).series[0]!.casillas.find((x) => x.codigo === codigo)!.estado).toBe("en_desarrollo");
  });
});
