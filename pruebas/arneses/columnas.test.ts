import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { nuevaOrg, proyectoAdjudicado } from "../escenario";
import { bd, cerrarBd } from "@/datos/conexion";
import * as t from "@/datos/esquema";
import { TABLAS } from "@/datos/roles";
import { leerEnlace, pareceDineroReal } from "@/dominio/columnas";
import { hoy } from "@/dominio/fechas";
import * as col from "@/modulos/columnas";
import * as com from "@/modulos/comercial";
import { historialDe } from "@/modulos/elementos";
import * as fin from "@/modulos/finanzas";
import type { Actor } from "@/modulos/nucleo";
import * as ops from "@/modulos/operaciones";
import { editarCelda, editarVarias } from "@/modulos/tableros";
import { tableroClientes, tableroPlan, tableroProyectos } from "@/ui/tablero/definiciones";
import { sumaNumeros, textoDe, type Columna, type Fila } from "@/ui/tablero/tipos";

/** Protege: que una columna creada por la empresa respete permisos, tipos e historial igual que las de SOREN. */
let e: Awaited<ReturnType<typeof nuevaOrg>>;
let admin: Actor;
beforeAll(async () => { e = await nuevaOrg(); admin = e.admin; });
afterAll(cerrarBd);
const crear = (r: string, tipo: string, extra: object = {}, a = admin) => col.crearColumna(a, r, { titulo: `Col ${randomUUID().slice(0, 8)}`, tipo, ...extra });
const cliente = (a = admin) => com.crearCliente(a, { nombre: `Cliente ${randomUUID().slice(0, 6)}` });
const gasto = async (a: Actor, d: object) => { await fin.crearGasto(a, d); return (await fin.listarGastos(a, {})).filas[0]!; };
const ETIQUETAS = [{ t: "Clima", c: "azul" }, { t: "Eléctrica", c: "naranja" }];

describe("columnas propias", () => {
  it("guarda cada tipo y lo muestra en el tablero con su formato", async () => {
    const { proyectoId: p } = await proyectoAdjudicado(admin);
    const ids = { texto: await crear("proyecto", "texto"), numero: await crear("proyecto", "numero", { sufijo: "m²", suma: true }), fecha: await crear("proyecto", "fecha"), estado: await crear("proyecto", "estado", { opciones: ETIQUETAS }), persona: await crear("proyecto", "persona"), si: await crear("proyecto", "si"), enlace: await crear("proyecto", "enlace") };
    const clima = (await col.columnasDe(admin, "proyecto")).find((c) => c.id === ids.estado.id)!.opciones[0]!;
    for (const [k, v] of [["texto", "Piso 3"], ["numero", "1.234,5"], ["fecha", "2026-03-01"], ["estado", clima.id], ["persona", admin.id!], ["si", "si"], ["enlace", "ejemplo.cl/carpeta"]] as const) await editarCelda(admin, "proyectos", p, ids[k].id, v);
    const d = await tableroProyectos(admin), f = d.filas.find((x) => x.id === p)!, texto = (k: keyof typeof ids) => textoDe(d.columnas.find((c) => c.id === ids[k].id)!, f);
    expect(Object.fromEntries(Object.keys(ids).map((k) => [k, texto(k as keyof typeof ids)]))).toMatchObject({ texto: "Piso 3", numero: "1.234,5 m²", estado: "Clima", persona: admin.nombre, si: "Sí", enlace: "https://ejemplo.cl/carpeta" });
    await editarCelda(admin, "proyectos", p, ids.texto.id, null);
    expect((await tableroProyectos(admin)).filas.find((x) => x.id === p)!.celdas[ids.texto.id]).toBeUndefined();
  });
  it("rechaza valores que no corresponden al tipo", async () => {
    const c = await cliente(), otra = await crear("cliente", "estado", { opciones: ETIQUETAS }), ajena = (await col.columnasDe(admin, "cliente")).find((x) => x.id === otra.id)!.opciones[0]!.id;
    for (const [tipo, extra, v] of [["numero", {}, "doce"], ["numero", {}, "1,23456"], ["numero", {}, "999999999999"], ["fecha", {}, "2026-02-31"], ["enlace", {}, "javascript:alert(1)"], ["enlace", {}, "https://u:clave@ejemplo.cl"], ["persona", {}, (await nuevaOrg()).admin.id!], ["estado", { opciones: ETIQUETAS }, ajena], ["texto", {}, "x".repeat(1001)]] as const) {
      const { id } = await crear("cliente", tipo, extra);
      await expect(editarCelda(admin, "clientes", c.id, id, v), `${tipo}: ${v.slice(0, 30)}`).rejects.toMatchObject({ codigo: "validacion", campos: { [id]: expect.any(String) } });
      await col.archivarColumna(admin, id, true);
    }
    expect(leerEnlace("localhost:3000")).toBeNull();
  });
  it("no deja pasar un número escrito a mano por dinero cobrado o pagado", async () => {
    for (const titulo of ["Cobrado", "Monto PAGADO", "Neto recibido", "Liquidada"]) await expect(crear("cuota", "numero", { titulo })).rejects.toMatchObject({ campos: { titulo: expect.any(String) } });
    expect(pareceDineroReal("Por cobrar estimado")).toBe(false);
  });
  it("aplica los permisos del registro al crear, escribir y leer", async () => {
    const { proyectoId, clienteId } = await proyectoAdjudicado(admin), q = (await fin.listarCuotas(admin, { proyectoId })).filas[0]!;
    const [comercial, operaciones, colaborador, finanzas] = [await e.persona("comercial"), await e.persona("operaciones"), await e.persona("colaborador"), await e.persona("finanzas")];
    for (const [a, r] of [[colaborador, "tarea"], [comercial, "cuota"], [operaciones, "cliente"], [finanzas, "proyecto"]] as const) await expect(crear(r, "texto", {}, a)).rejects.toMatchObject({ codigo: "sin_permiso" });
    const enCuota = await crear("cuota", "texto", {}, finanzas), enCliente = await crear("cliente", "texto", {}, comercial), enProyecto = await crear("proyecto", "texto", {}, operaciones);
    await editarCelda(finanzas, "cuotas", q.id, enCuota.id, "Secreto financiero");
    await expect(editarCelda(operaciones, "cuotas", q.id, enCuota.id, "x")).rejects.toMatchObject({ codigo: "sin_permiso" });
    await expect(editarCelda(finanzas, "clientes", clienteId, enCliente.id, "x")).rejects.toMatchObject({ codigo: "sin_permiso" });
    await expect(col.columnasDe(operaciones, "cuota")).rejects.toMatchObject({ codigo: "sin_permiso" });
    await expect(col.valoresDe(operaciones, "cuota", [q.id])).rejects.toMatchObject({ codigo: "sin_permiso" });
    // Operaciones no distingue una columna de Finanzas de una que no existe.
    await expect(col.archivarColumna(operaciones, enCuota.id, true)).rejects.toMatchObject({ codigo: "no_encontrado" });
    const eventos = await bd().select().from(t.auditoria).where(and(eq(t.auditoria.organizacionId, admin.organizacionId), eq(t.auditoria.accion, "columna.valor"), eq(t.auditoria.entidadId, q.id)));
    expect(eventos.map((x) => x.visibilidad)).toEqual(["finanzas.leer"]);
    // Quien no participa en el proyecto no lo ve, aunque pueda editar tareas.
    const enTarea = await crear("tarea", "texto"), tarea = (await ops.planDe(admin, proyectoId)).tareas[0]!;
    await expect(editarCelda(colaborador, "tareas", tarea.id, enTarea.id, "x")).rejects.toMatchObject({ codigo: "no_encontrado" });
    const ajeno = (await nuevaOrg()).admin;
    await expect(editarCelda(ajeno, "proyectos", proyectoId, enProyecto.id, "x")).rejects.toMatchObject({ codigo: "no_encontrado" });
    await expect(editarCelda(ajeno, "clientes", (await cliente(ajeno)).id, enCliente.id, "x")).rejects.toMatchObject({ codigo: "no_encontrado" });
    await expect(col.actualizarColumna(ajeno, enCliente.id, { titulo: "x" })).rejects.toMatchObject({ codigo: "no_encontrado" });
    for (const tabla of ["columnas_propias", "columna_opciones", "columna_valores"]) expect(TABLAS[tabla]!.portal).toBeUndefined();
  });
  it("una columna no sirve para otro tipo de registro", async () => {
    const c = await cliente(), { id } = await crear("proyecto", "texto");
    await expect(editarCelda(admin, "clientes", c.id, id, "x")).rejects.toMatchObject({ codigo: "no_encontrado" });
  });
  it("deja autor y diferencia en el historial, y no anota lo que no cambió", async () => {
    const c = await cliente(), { id } = await crear("cliente", "numero", { titulo: "Sucursales" });
    for (const v of ["3", "3", "3,0", "4,5"]) await editarCelda(admin, "clientes", c.id, id, v);
    const h = (await historialDe(admin, "cliente", c.id)).filter((x) => x.accion === "columna.valor");
    expect(h).toHaveLength(2);
    expect(h[0]).toMatchObject({ actor_nombre: admin.nombre, cambios: { Sucursales: { antes: "3", despues: "4,5" } } });
  });
  it("en un proyecto cerrado no cambia el plan; un gasto pagado sí admite anotaciones", async () => {
    const { proyectoId } = await proyectoAdjudicado(admin), tarea = (await ops.planDe(admin, proyectoId)).tareas[0]!, a = await crear("tarea", "texto"), b = await crear("gasto", "texto");
    await ops.cambiarEstadoProyecto(admin, proyectoId, { estado: "cancelado", motivo: "Prueba" });
    await expect(editarCelda(admin, "tareas", tarea.id, a.id, "x")).rejects.toMatchObject({ estadoHttp: 422 });
    const g = await gasto(admin, { tipo: "fijo", concepto: "Licencias", moneda: "CLP", monto: "1000", fecha: hoy() });
    await fin.cambiarEstadoGasto(admin, g.id, { estado: "aprobado" }); await fin.cambiarEstadoGasto(admin, g.id, { estado: "pagado", fecha: hoy(), referencia: "T-1" });
    await editarCelda(admin, "gastos", g.id, b.id, "Enviado a contabilidad");
  });
  it("archivar una columna o una etiqueta conserva los datos y deja de ofrecerlas", async () => {
    const c = await cliente(), { id } = await crear("cliente", "estado", { titulo: "Segmento", opciones: ETIQUETAS });
    const leer = async () => (await col.columnasDe(admin, "cliente")).find((x) => x.id === id)!, [clima, electrica] = (await leer()).opciones;
    await editarCelda(admin, "clientes", c.id, id, clima!.id);
    await col.actualizarColumna(admin, id, { titulo: "Segmento", opciones: [{ id: electrica!.id, t: "Eléctrica", c: "rojo" }] });
    const d = await tableroClientes(admin), f = d.filas.find((x) => x.id === c.id)!;
    expect(textoDe(d.columnas.find((x) => x.id === id)!, f)).toBe("Clima");
    await expect(editarCelda(admin, "clientes", (await cliente()).id, id, clima!.id)).rejects.toMatchObject({ codigo: "validacion" });
    await col.actualizarColumna(admin, id, { titulo: "Segmento", opciones: [{ id: electrica!.id, t: "Eléctrica", c: "rojo" }, { t: "clima", c: "verde" }] });
    expect((await leer()).opciones.filter((o) => !o.archivada).map((o) => [o.id, o.t])).toEqual([[electrica!.id, "Eléctrica"], [clima!.id, "clima"]]);
    await col.archivarColumna(admin, id, true);
    await expect(editarCelda(admin, "clientes", c.id, id, electrica!.id)).rejects.toMatchObject({ codigo: "no_encontrado" });
    expect((await tableroClientes(admin)).columnas.some((x) => x.id === id)).toBe(false);
    await col.archivarColumna(admin, id, false);
    expect((await tableroClientes(admin)).filas.find((x) => x.id === c.id)!.celdas[id]).toBe(clima!.id);
  });
  it("mueve columnas y completa también las subtareas", async () => {
    const o = await nuevaOrg(), { proyectoId } = await proyectoAdjudicado(o.admin), [a, b] = [await crear("tarea", "texto", {}, o.admin), await crear("tarea", "si", {}, o.admin)];
    await col.moverColumna(o.admin, b.id, false); await col.moverColumna(o.admin, b.id, false);
    const sub = (await ops.planDe(o.admin, proyectoId)).tareas.find((x) => x.padre_id)!;
    await editarCelda(o.admin, "tareas", sub.id, a.id, "En subtarea");
    const d = await tableroPlan(o.admin, await ops.fichaProyecto(o.admin, proyectoId));
    expect(d.columnas.filter((c) => c.propia).map((c) => c.id)).toEqual([b.id, a.id]);
    expect(d.filas.flatMap((f) => f.sub ?? []).find((s) => s.id === sub.id)!.celdas[a.id]).toBe("En subtarea");
  });
  it("cambia varias filas a la vez", async () => {
    const l = await Promise.all([cliente(), cliente()]), { id } = await crear("cliente", "persona");
    expect(await editarVarias(admin, "clientes", [...l.map((c) => c.id), randomUUID()], id, admin.id)).toMatchObject({ hechas: 2, motivos: [expect.any(String)] });
  });
  it("dos personas a la vez no repiten el título ni superan el máximo", async () => {
    const { admin: a } = await nuevaOrg(), igual = await Promise.allSettled([1, 2, 3].map(() => crear("gasto", "texto", { titulo: "Centro de costo" }, a)));
    expect(igual.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    await expect(crear("gasto", "texto", { titulo: "centro de COSTO" }, a)).rejects.toMatchObject({ codigo: "conflicto" });
    const muchas = await Promise.allSettled(Array.from({ length: 22 }, () => crear("gasto", "si", {}, a)));
    expect(muchas.filter((r) => r.status === "fulfilled")).toHaveLength(19);
    const c = await gasto(a, { tipo: "fijo", concepto: "Arriendo", moneda: "CLP", monto: "1000", fecha: hoy() }), [x] = await col.columnasDe(a, "gasto");
    await Promise.all(["si", "si", "si"].map((v) => editarCelda(a, "gastos", c.id, x!.id, v)));
    expect(await col.valoresDe(a, "gasto", [c.id])).toHaveLength(1);
  });
  it("la base rechaza un valor de otro tipo, de otro registro o con la etiqueta de otra columna", async () => {
    const c = await cliente(), { id } = await crear("cliente", "numero"), e1 = await crear("cliente", "estado", { opciones: ETIQUETAS }), e2 = await crear("cliente", "estado", { opciones: ETIQUETAS });
    const base = { columnaId: id, organizacionId: admin.organizacionId, registro: "cliente", tipo: "numero", clienteId: c.id } as const, ajena = (await col.columnasDe(admin, "cliente")).find((x) => x.id === e2.id)!.opciones[0]!.id;
    for (const v of [{ ...base, texto: "x" }, { ...base, tipo: "texto", texto: "x" }, { ...base, registro: "gasto", numero: "1" }, { ...base, organizacionId: (await nuevaOrg()).org.id, numero: "1" }, { ...base, columnaId: e1.id, tipo: "estado", opcionId: ajena }] as (typeof t.columnaValores.$inferInsert)[])
      await expect(bd().insert(t.columnaValores).values(v)).rejects.toThrow();
  });
  it("suma sin arrastrar error decimal", () => {
    const c: Columna = { id: "n", t: "N", tipo: "numero" }, f = (n: number | null): Fila => ({ id: String(n), nombre: "", grupo: "", celdas: { n } });
    expect(sumaNumeros(c, [f(0.1), f(0.2), f(null), f(1e-4)])).toBe(0.3001);
  });
});
