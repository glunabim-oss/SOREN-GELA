import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { HITOS, nuevaOrg, presupuestoAprobado } from "../escenario";
import { cerrarBd } from "@/datos/conexion";
import { abreviarTotales } from "@/dominio/dinero";
import { hoy, sumarDias } from "@/dominio/fechas";
import { adjudicar } from "@/modulos/adjudicacion";
import * as com from "@/modulos/comercial";
import type { Actor } from "@/modulos/nucleo";

/** Protege: que el río diga lo que dicen las oportunidades, sin mezclar monedas, y que nadie vea el de otra organización. */
let e: Awaited<ReturnType<typeof nuevaOrg>>, admin: Actor, cliente: string;
beforeAll(async () => { e = await nuevaOrg(); admin = e.admin; cliente = (await com.crearCliente(admin, { nombre: "Cliente del río" })).id; });
afterAll(cerrarBd);
const abrir = async (a: Actor, clienteId: string, nombre: string, neto?: string, moneda = "CLP") => {
  const o = await com.crearOportunidad(a, { clienteId, nombre });
  if (neto) await com.crearPresupuesto(a, o.id, { moneda, neto, impuestoPuntos: "19", hitos: HITOS });
  return o.id;
};
const ver = async (id: string, a = admin) => (await com.rioComercial(a)).oportunidades.find((o) => o.id === id);

describe("el río de Comercial", () => {
  it("compara tamaños solo dentro de cada moneda y no suma monedas", async () => {
    const otra = await nuevaOrg(), c = (await com.crearCliente(otra.admin, { nombre: "C" })).id;
    const [grande, media, uf, sin] = [await abrir(otra.admin, c, "Grande", "8000000"), await abrir(otra.admin, c, "Media", "2000000"), await abrir(otra.admin, c, "En UF", "100", "UF"), await abrir(otra.admin, c, "Sin monto")];
    const r = await com.rioComercial(otra.admin), peso = (id: string) => r.oportunidades.find((o) => o.id === id)!.peso;
    expect([grande, media, uf, sin].map(peso)).toEqual([1, 0.25, 1, 0]);
    expect(r.neto).toEqual(abreviarTotales([{ moneda: "UF", monto: "100" }, { moneda: "CLP", monto: "10000000" }]));
    expect(r.neto).toHaveLength(2);
    expect(r.etapas.map((x) => [x.id, x.n])).toEqual([["nueva", 1], ["en_estudio", 3], ["propuesta_enviada", 0], ["pre_cierre", 0]]);
  });
  it("muestra el último próximo paso y lo marca atrasado solo si su fecha ya pasó", async () => {
    const id = await abrir(admin, cliente, "Con seguimiento");
    expect(await ver(id)).toMatchObject({ paso: null, atrasada: false });
    await com.registrarSeguimiento(admin, { oportunidadId: id, detalle: "x", proximaAccion: "Llamar", proximaFecha: sumarDias(hoy(), -1) });
    expect(await ver(id)).toMatchObject({ paso: "Llamar", atrasada: true });
    await com.registrarSeguimiento(admin, { oportunidadId: id, detalle: "x", proximaAccion: "Visitar", proximaFecha: hoy() });
    expect(await ver(id)).toMatchObject({ paso: "Visitar", atrasada: false });
  });
  it("una ganada o perdida sale del río y se cuenta en el año", async () => {
    const otra = await nuevaOrg(), { oportunidadId, presupuestoId, clienteId } = await presupuestoAprobado(otra.admin);
    expect(await ver(oportunidadId, otra.admin)).toMatchObject({ estado: "pre_cierre", presupuesto: { id: presupuestoId, estado: "aprobado", cuotas: 2 } });
    await adjudicar(otra.admin, presupuestoId, { nombre: "P", tipo: "proyecto", inicio: hoy() });
    await com.cambiarEstadoOportunidad(otra.admin, await abrir(otra.admin, clienteId, "Se pierde"), { estado: "perdida", motivoPerdida: "Precio" });
    expect(await com.rioComercial(otra.admin)).toMatchObject({ oportunidades: [], neto: [], ganadas: 1, perdidas: 1 });
  });
  it("cada organización ve solo lo suyo, y sin permiso comercial no se ve", async () => {
    const id = await abrir(admin, cliente, "Privada", "500000"), otra = await nuevaOrg();
    expect(await ver(id, otra.admin)).toBeUndefined();
    expect(await ver(id, await e.persona("finanzas"))).toBeDefined();
    for (const rol of ["operaciones", "colaborador", "soporte"] as const) await expect(com.rioComercial(await e.persona(rol))).rejects.toMatchObject({ codigo: "sin_permiso" });
  });
  it("quien solo lee no puede mover una burbuja aunque llame a la operación", async () => {
    const id = await abrir(admin, cliente, "Fija");
    await expect(com.cambiarEstadoOportunidad(await e.persona("finanzas"), id, { estado: "en_estudio" })).rejects.toMatchObject({ codigo: "sin_permiso" });
    expect(await ver(id)).toMatchObject({ estado: "nueva" });
  });
});
