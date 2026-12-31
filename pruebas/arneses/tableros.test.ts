import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { nuevaOrg, proyectoAdjudicado } from "../escenario";
import { bd, cerrarBd } from "@/datos/conexion";
import { hoy } from "@/dominio/fechas";
import * as com from "@/modulos/comercial";
import { comentar, comentariosDe, contarComentarios, historialDe } from "@/modulos/elementos";
import * as fin from "@/modulos/finanzas";
import type { Actor } from "@/modulos/nucleo";
import * as ops from "@/modulos/operaciones";
import { agregarFila, editarCelda, editarVarias } from "@/modulos/tableros";
import { tableroCuotas, tableroLiquidaciones, tableroOportunidades, tableroPlan, tableroProyectos, tableroTareas } from "@/ui/tablero/definiciones";
import { totales, type Fila } from "@/ui/tablero/tipos";

/** Protege: que editar desde un tablero respete las mismas reglas que los formularios. */
let e: Awaited<ReturnType<typeof nuevaOrg>>;
let admin: Actor;
beforeAll(async () => { e = await nuevaOrg(); admin = e.admin; });
afterAll(cerrarBd);
const fila = (l: Fila[], id: string) => l.find((f) => f.id === id)!;

describe("edición por celda", () => {
  it("dos personas editan celdas distintas de la misma fila sin pisarse", async () => {
    const c = await com.crearCliente(admin, { nombre: "Cliente celda", giro: "Hotelería" });
    await Promise.all([editarCelda(admin, "clientes", c.id, "razonSocial", "Celda SpA"), editarCelda(admin, "clientes", c.id, "nombre", "Cliente nuevo")]);
    expect(await com.obtenerCliente(admin, c.id)).toMatchObject({ nombre: "Cliente nuevo", razonSocial: "Celda SpA", giro: "Hotelería" });
  });
  it("aplica las mismas reglas que los formularios y deja autor", async () => {
    const p = await proyectoAdjudicado(admin), [t] = (await ops.planDe(admin, p.proyectoId)).tareas.filter((x) => x.titulo === "Levantamiento");
    await expect(editarCelda(admin, "tareas", t!.id, "estado", "completada")).rejects.toMatchObject({ codigo: "subtareas_abiertas" });
    await expect(editarCelda(admin, "tareas", t!.id, "titulo", null)).rejects.toMatchObject({ campos: { titulo: expect.any(String) } });
    await expect(editarCelda(admin, "proyectos", p.proyectoId, "estado", "congelado")).rejects.toMatchObject({ campos: { motivo: expect.any(String) } });
    await expect(editarCelda(admin, "oportunidades", p.oportunidadId, "estado", "nueva")).rejects.toThrow();
    await editarCelda(admin, "tareas", t!.id, "prioridad", "alta");
    expect((await historialDe(admin, "tarea", t!.id))[0]).toMatchObject({ actor_nombre: admin.nombre });
  });
  it("rechaza columnas calculadas, inventadas o heredadas del objeto, y a quien no tiene permiso", async () => {
    const p = await proyectoAdjudicado(admin), q = (await fin.listarCuotas(admin, { proyectoId: p.proyectoId })).filas[0]!;
    for (const [tablero, columna] of [["cuotas", "cobrado"], ["cuotas", "situacion"], ["clientes", "organizacionId"], ["clientes", "constructor"], ["__proto__", "toString"], ["proyectos", "codigo"]] as const)
      await expect(editarCelda(admin, tablero, q.id, columna, "1")).rejects.toMatchObject({ estadoHttp: 403 });
    const comercial = await e.persona("comercial");
    await expect(editarCelda(comercial, "cuotas", q.id, "fechaPrevista", hoy(), { motivo: "x" })).rejects.toMatchObject({ estadoHttp: 403 });
    await expect(editarCelda((await nuevaOrg()).admin, "proyectos", p.proyectoId, "prioridad", "alta")).rejects.toMatchObject({ estadoHttp: 404 });
  });
  it("en lote, cada fila responde por sí sola", async () => {
    const p = await proyectoAdjudicado(admin), { tareas } = await ops.planDe(admin, p.proyectoId);
    const ids = tareas.map((x) => x.id).filter((id) => tareas.find((x) => x.id === id)!.titulo !== "Visita");
    const r = await editarVarias(admin, "tareas", [...ids, ids[0]!], "estado", "completada");
    expect(r.hechas).toBe(ids.length - 1); expect(r.motivos).toHaveLength(1);
  });
  it("agrega filas en su grupo: tarea, subtarea, fase y tarea general", async () => {
    const p = await proyectoAdjudicado(admin);
    await agregarFila(admin, "fases", "Puesta en marcha", { proyectoId: p.proyectoId });
    const { fases } = await ops.planDe(admin, p.proyectoId), nueva = fases.at(-1)!;
    expect(nueva).toMatchObject({ nombre: "Puesta en marcha", orden: 3 });
    await agregarFila(admin, "tareas", "Pruebas", { proyectoId: p.proyectoId, grupo: nueva.id });
    const ficha = await ops.fichaProyecto(admin, p.proyectoId), madre = (await tableroPlan(admin, ficha)).filas.find((f) => f.nombre === "Pruebas")!;
    expect(madre.grupo).toBe(nueva.id);
    await agregarFila(admin, "tareas", "Informe", { proyectoId: p.proyectoId, padreId: madre.id, grupo: nueva.id });
    expect(fila((await tableroPlan(admin, ficha)).filas, madre.id).sub!.map((s) => s.nombre)).toEqual(["Informe"]);
    await agregarFila(admin, "tareas", "Compromiso transversal", { grupo: "abiertas" });
    expect((await tableroTareas(admin, "generales")).filas.map((f) => f.nombre)).toContain("Compromiso transversal");
    await expect(agregarFila(admin, "proyectos", "Atajo", {})).rejects.toMatchObject({ estadoHttp: 403 });
  });
});

describe("comentarios", () => {
  it("siguen el acceso al registro, dentro y fuera de la organización", async () => {
    const p = await proyectoAdjudicado(admin), q = (await fin.listarCuotas(admin, { proyectoId: p.proyectoId })).filas[0]!, col = await e.persona("colaborador");
    await comentar(admin, "cuota", q.id, "El cliente paga el viernes."); await comentar(admin, "proyecto", p.proyectoId, "Partimos.");
    expect(await comentariosDe(admin, "cuota", q.id)).toMatchObject([{ texto: "El cliente paga el viernes.", autor: admin.nombre }]);
    expect(await contarComentarios(admin, "cuota")).toMatchObject({ [q.id]: 1 });
    await expect(comentariosDe(col, "proyecto", p.proyectoId)).rejects.toMatchObject({ estadoHttp: 404 });
    await ops.modificarEquipo(admin, p.proyectoId, { usuarioId: col.id });
    expect(await comentariosDe(col, "proyecto", p.proyectoId)).toHaveLength(1);
    await expect(comentariosDe(col, "cuota", q.id)).rejects.toMatchObject({ estadoHttp: 403 });
    await expect(comentar((await nuevaOrg()).admin, "cuota", q.id, "Ajeno")).rejects.toMatchObject({ estadoHttp: 404 });
    await expect(comentar(admin, "cuota", q.id, "  ")).rejects.toThrow();
  });
});

describe("tableros", () => {
  it("muestran lo previsto y lo cobrado en columnas distintas y suman sin mezclar monedas", async () => {
    const o = await nuevaOrg(), clp = await proyectoAdjudicado(o.admin), uf = await proyectoAdjudicado(o.admin, { moneda: "UF", neto: "100" });
    const d = await tableroCuotas(o.admin), col = (id: string) => d.columnas.find((c) => c.id === id)!;
    expect(d.filas).toHaveLength(4);
    expect(totales(col("total"), d.filas)).toHaveLength(2);
    expect(totales(col("cobrado"), d.filas).join(" ")).not.toMatch(/[1-9]/);
    expect(col("cobrado").edita ?? col("situacion").edita).toBeFalsy();
    const liq = await tableroLiquidaciones(o.admin); expect(liq.filas).toHaveLength(0);
    expect((await tableroProyectos(o.admin)).filas.map((f) => f.id).sort()).toEqual([clp.proyectoId, uf.proyectoId].sort());
  });
  it("no ofrecen editar ni columnas ajenas a quien solo puede leer", async () => {
    const p = await proyectoAdjudicado(admin), col = await e.persona("colaborador");
    await ops.modificarEquipo(admin, p.proyectoId, { usuarioId: col.id });
    const d = await tableroProyectos(col);
    expect(d.filas.map((f) => f.id)).toEqual([p.proyectoId]);
    expect(d.columnas.some((c) => c.edita)).toBe(false);
    expect(JSON.stringify(d)).not.toContain("/comercial/");
    await expect(tableroOportunidades(col)).rejects.toMatchObject({ estadoHttp: 403 });
    await expect(tableroCuotas(col)).rejects.toMatchObject({ estadoHttp: 403 });
  });
  it("la base exige que cada comentario pertenezca a un solo registro", async () => {
    await expect(bd().execute(sql`insert into comentarios (organizacion_id, texto, autor_id) values (${e.org.id}, 'suelto', ${admin.id})`)).rejects.toThrow();
  });
});
