import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { nuevaOrg, proyectoAdjudicado } from "../escenario";
import { bd, cerrarBd } from "@/datos/conexion";
import * as t from "@/datos/esquema";
import { ROLES } from "@/dominio/permisos";
import { type ContenidoVista, filtroPerdido, firmaVista, LISTA_TABLEROS, TABLEROS, VALOR_OCULTO } from "@/dominio/vistas";
import { listarProyectos } from "@/modulos/operaciones";
import type { Actor } from "@/modulos/nucleo";
import * as v from "@/modulos/vistas";
import { tableroCaja, tableroDocumentos, tableroGastos, tableroProyectos, tableroTareas } from "@/ui/tablero/definiciones";

/** Protege: que una vista compartida muestre lo mismo a todos sin mostrar más de lo que cada uno puede ver, y que nadie pise ni pierda el trabajo de otro. */
let e: Awaited<ReturnType<typeof nuevaOrg>>, admin: Actor, ventas: Actor, colaborador: Actor;
beforeAll(async () => { e = await nuevaOrg(); admin = e.admin; ventas = await e.persona("comercial"); colaborador = await e.persona("colaborador"); });
afterAll(cerrarBd);
const BASE: ContenidoVista = { forma: "tabla", busqueda: "", filtros: { estado: ["activo"] }, orden: { col: "nombre", desc: true }, agrupar: null, ocultas: ["giro"] };
const nombre = () => `Vista ${randomUUID().slice(0, 8)}`;
const crear = (a: Actor, tablero = "clientes", equipo = false, c: unknown = BASE, n = nombre()) => v.crearVista(a, tablero, { nombre: n, equipo }, c);
const ver = async (a: Actor, tablero: (typeof LISTA_TABLEROS)[number], id: string) => (await v.vistasDe(a, tablero)).find((x) => x.id === id);

describe("vistas guardadas", () => {
  it("conserva lo elegido y la del equipo se ve igual para otra persona", async () => {
    const { id } = await crear(ventas, "clientes", true);
    expect((await ver(admin, "clientes", id))!).toMatchObject({ equipo: true, propia: false, version: 1, contenido: BASE });
  });
  it("una personal no existe para nadie más, ni para quien administra", async () => {
    const { id } = await crear(ventas);
    expect(await ver(ventas, "clientes", id)).toMatchObject({ propia: true });
    expect(await ver(admin, "clientes", id)).toBeUndefined();
    for (const f of [() => v.actualizarVista(admin, id, { nombre: "Mía" }), () => v.guardarVista(admin, id, 1, BASE), () => v.eliminarVista(admin, id)]) await expect(f()).rejects.toMatchObject({ codigo: "no_encontrado" });
  });
  it("ver y crear exige acceso al tablero; compartir, además, poder modificarlo", async () => {
    for (const x of ["cuotas", "caja"]) await expect(crear(ventas, x)).rejects.toMatchObject({ estadoHttp: 403 });
    await expect(v.vistasDe(colaborador, "clientes")).rejects.toMatchObject({ estadoHttp: 403 });
    await expect(crear(colaborador, "mias", true)).rejects.toMatchObject({ estadoHttp: 403 });
    const { id } = await crear(colaborador, "mias"), { id: equipo } = await crear(admin, "mias", true);
    await expect(v.actualizarVista(colaborador, id, { nombre: "Compartida", equipo: true })).rejects.toMatchObject({ estadoHttp: 403 });
    for (const f of [() => v.guardarVista(colaborador, equipo, 1, BASE), () => v.eliminarVista(colaborador, equipo)]) await expect(f()).rejects.toMatchObject({ estadoHttp: 403 });
    // Finanzas lee la cartera, pero no la modifica: no decide lo que ve Comercial.
    await expect(crear(await e.persona("finanzas"), "clientes", true)).rejects.toMatchObject({ estadoHttp: 403 });
    await expect(crear({ ...admin, tipo: "servicio", id: null })).rejects.toMatchObject({ estadoHttp: 403 });
    await expect(crear(admin, "otro")).rejects.toMatchObject({ codigo: "no_encontrado" });
  });
  it("otra organización no la ve ni la toca", async () => {
    const { id } = await crear(admin, "clientes", true), { admin: ajeno } = await nuevaOrg();
    expect(await ver(ajeno, "clientes", id)).toBeUndefined();
    await expect(v.eliminarVista(ajeno, id)).rejects.toMatchObject({ codigo: "no_encontrado" });
  });
  it("no muestra más filas que el tablero, ni revela por un filtro el proyecto de otros", async () => {
    const p = await proyectoAdjudicado(admin), { codigo } = (await listarProyectos(admin, {})).filas.find((x) => x.id === p.proyectoId)!;
    const { id } = await crear(admin, "mias", true, { ...BASE, filtros: { proyecto: [codigo] }, ocultas: [] });
    const suyo = await tableroTareas(colaborador, "mias"), filtro = suyo.vistas.lista.find((x) => x.id === id)!.contenido.filtros;
    expect(filtro).toEqual({ proyecto: [VALOR_OCULTO] });
    expect(JSON.stringify(suyo)).not.toContain(codigo);
    expect((await tableroTareas(admin, "mias")).vistas.lista.find((x) => x.id === id)!.contenido.filtros).toEqual({ proyecto: [codigo] });
    expect((await tableroProyectos(colaborador)).filas).toHaveLength(0);
  });
  it("si dos personas la cambian, la segunda se entera y no pisa a la primera", async () => {
    const { id } = await crear(admin, "clientes", true);
    const r = await Promise.allSettled([v.guardarVista(admin, id, 1, { ...BASE, busqueda: "a" }), v.guardarVista(ventas, id, 1, { ...BASE, busqueda: "b" })]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect((r.find((x) => x.status === "rejected") as PromiseRejectedResult).reason).toMatchObject({ codigo: "conflicto" });
    const x = (await ver(admin, "clientes", id))!;
    expect(x.version).toBe(2);
    await v.guardarVista(ventas, id, 2, BASE);
  });
  it("no repite nombres ni supera el máximo, tampoco a la vez", async () => {
    const o = await nuevaOrg(), otra = await o.persona("comercial"), igual = await Promise.allSettled([1, 2, 3].map(() => crear(o.admin, "clientes", true, BASE, "Urgentes")));
    expect(igual.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    await expect(crear(otra, "clientes", true, BASE, "URGENTES")).rejects.toMatchObject({ codigo: "conflicto", campos: { nombre: expect.any(String) } });
    // El mismo nombre sirve en otro tablero y entre las personales de cada quien.
    await crear(o.admin, "oportunidades", true, BASE, "Urgentes"); await crear(otra, "clientes", false, BASE, "Urgentes");
    const mia = await crear(o.admin, "clientes", false, BASE, "Urgentes");
    await expect(v.actualizarVista(o.admin, mia.id, { nombre: "Urgentes", equipo: true })).rejects.toMatchObject({ codigo: "conflicto" });
    const muchas = await Promise.allSettled(Array.from({ length: 32 }, () => crear(o.admin, "clientes", true)));
    expect(muchas.filter((x) => x.status === "fulfilled")).toHaveLength(29);
  });
  it("audita lo que cambia para el equipo, visible solo para quien ve ese tablero", async () => {
    const { id } = await crear(ventas), eventos = () => bd().select().from(t.auditoria).where(and(eq(t.auditoria.entidad, "vista"), eq(t.auditoria.entidadId, id))).orderBy(t.auditoria.id);
    await v.guardarVista(ventas, id, 1, BASE); await v.actualizarVista(ventas, id, { nombre: "Personal" });
    expect(await eventos()).toHaveLength(0);
    await v.actualizarVista(ventas, id, { nombre: "Del equipo", equipo: true }); await v.actualizarVista(ventas, id, { nombre: "Del equipo", equipo: true });
    // No vuelve a ser personal: otra persona puede estar usándola.
    await v.actualizarVista(ventas, id, { nombre: "Otro nombre", equipo: false });
    await v.guardarVista(ventas, id, 2, BASE); await v.eliminarVista(ventas, id);
    const l = await eventos();
    expect(l.map((x) => x.accion)).toEqual(["vista.compartir", "vista.actualizar", "vista.actualizar", "vista.eliminar"]);
    expect(new Set(l.map((x) => x.visibilidad))).toEqual(new Set(["comercial.leer"]));
    await expect(v.eliminarVista(ventas, id)).rejects.toMatchObject({ codigo: "no_encontrado" });
  });
  it("rechaza un contenido que no es una vista", async () => {
    for (const c of [null, {}, { ...BASE, forma: "otra" }, { ...BASE, filtros: { estado: "activo" } }, { ...BASE, ocultas: Array(81).fill("x") }, { ...BASE, busqueda: "x".repeat(201) }, { ...BASE, filtros: { estado: Array(201).fill("x") } }]) await expect(crear(admin, "clientes", false, c)).rejects.toMatchObject({ codigo: "validacion" });
    const { id } = await crear(admin, "clientes", false, { ...BASE, extra: "x", filtros: { estado: [], tipo: ["a"] } });
    expect((await ver(admin, "clientes", id))!.contenido).toEqual({ ...BASE, filtros: { tipo: ["a"] } });
  });
  it("todo tablero entrega sus vistas, y alguien puede compartir en cada uno", async () => {
    for (const x of LISTA_TABLEROS) {
      const { id } = await crear(admin, x, true);
      expect(await ver(admin, x, id)).toBeDefined();
      expect(Object.values(ROLES).filter((r) => (["tableros.columnas", TABLEROS[x].leer, TABLEROS[x].editar] as const).every((p) => (r.permisos as readonly string[]).includes(p))).length, x).toBeGreaterThan(1);
    }
    const l = await Promise.all([tableroCaja(admin, { desde: "2026-01-01", hasta: "2026-12-31" }), tableroDocumentos(admin), tableroGastos(admin), tableroGastos(admin, "fijo")]);
    expect(l.map((d) => [d.id, d.vistas.lista.length])).toEqual([["caja", 1], ["documentos", 1], ["gastos-todos", 1], ["gastos-fijo", 1]]);
  });
});
describe("comparar vistas", () => {
  const ids = new Set(["estado", "tipo", "giro"]);
  it("no ve cambios donde solo varía el orden de elección o una columna que ya no está", () => {
    const a: ContenidoVista = { ...BASE, filtros: { estado: ["a", "b"], tipo: ["x"] }, ocultas: ["giro", "tipo"] }, b: ContenidoVista = { ...BASE, busqueda: " ", filtros: { tipo: ["x"], estado: ["b", "a"], giro: [], vieja: ["z"] }, ocultas: ["tipo", "vieja", "giro"] };
    expect(firmaVista(a, ids)).toBe(firmaVista(b, ids));
    for (const c of [{ forma: "tablero" }, { busqueda: "x" }, { orden: null }, { agrupar: "tipo" }, { ocultas: [] }, { filtros: {} }] as Partial<ContenidoVista>[]) expect(firmaVista({ ...a, ...c }, ids)).not.toBe(firmaVista(a, ids));
  });
  it("avisa cuando un filtro quedó sin su columna", () => {
    expect([filtroPerdido(BASE, ids), filtroPerdido({ ...BASE, filtros: { vieja: ["z"] } }, ids), filtroPerdido({ ...BASE, filtros: { vieja: [] } }, ids)]).toEqual([false, true, false]);
  });
});
