import { and, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bd, cerrarBd } from "@/datos/conexion";
import * as t from "@/datos/esquema";
import { hoy, sumarDias } from "@/dominio/fechas";
import { adjudicar, planificarProyecto } from "@/modulos/adjudicacion";
import * as com from "@/modulos/comercial";
import { crearPropuesta, indicadores, listarActividad, resolverPropuesta } from "@/modulos/direccion";
import { abrirVersion, listarDocumentos, subirArchivo } from "@/modulos/documentos";
import * as fin from "@/modulos/finanzas";
import { conciliar, importar, informeConciliacion } from "@/modulos/migracion";
import type { Actor } from "@/modulos/nucleo";
import * as ops from "@/modulos/operaciones";
import * as portal from "@/modulos/portal";
import { ejecutarSiguiente, encolar, evaluarAlertas } from "@/modulos/trabajos";
import { nuevaOrg, presupuestoAprobado, proyectoAdjudicado } from "./escenario";

let e: Awaited<ReturnType<typeof nuevaOrg>>;
let admin: Actor;
beforeAll(async () => { e = await nuevaOrg(); admin = e.admin; });
afterAll(cerrarBd);
const contar = async (tabla: string, donde: ReturnType<typeof sql>) => Number((await bd().execute(sql`select count(*) as n from ${sql.raw(tabla)} where ${donde}`)).rows[0]!.n);
const cobro = (cuotaId: string, monto: string, referencia: string, mas = {}) => ({ fecha: hoy(), moneda: "CLP", origen: "Transferencia", referencia, aplicaciones: [{ cuotaId, monto }], ...mas });

describe("adjudicación", () => {
  it("crea proyecto, plan y cuotas; repetirla no duplica nada", async () => {
    const p = await proyectoAdjudicado(admin);
    const otra = await adjudicar(admin, p.presupuestoId, { nombre: "Otro nombre", tipo: "proyecto", codigo: "ID-9999" });
    expect(otra).toEqual({ proyectoId: p.proyectoId, codigo: p.codigo, yaExistia: true });
    expect(await contar("cuotas", sql`proyecto_id = ${p.proyectoId}`)).toBe(2);
    expect(await contar("tareas", sql`proyecto_id = ${p.proyectoId}`)).toBe(4);
    expect((await com.obtenerOportunidad(admin, p.oportunidadId)).estado).toBe("ganada");
  });
  it("resiste ocho adjudicaciones simultáneas", async () => {
    const p = await presupuestoAprobado(admin);
    const r = await Promise.all(Array.from({ length: 8 }, () => adjudicar(admin, p.presupuestoId, { nombre: "Simultáneo", tipo: "proyecto" })));
    expect(new Set(r.map((x) => x.proyectoId)).size).toBe(1);
    expect(r.filter((x) => !x.yaExistia)).toHaveLength(1);
    expect(await contar("cuotas", sql`presupuesto_id = ${p.presupuestoId}`)).toBe(2);
  });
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
  it("dos cobros simultáneos no superan la cuota", async () => {
    const p = await proyectoAdjudicado(admin);
    const [c1] = (await fin.listarCuotas(admin, { proyectoId: p.proyectoId })).filas;
    const r = await Promise.allSettled([1, 2, 3].map((i) => fin.registrarCobro(admin, cobro(c1!.id, "59500", `S-${p.codigo}-${i}`))));
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect(await fin.obtenerCuota(admin, c1!.id)).toMatchObject({ estado: "cobrada", pendiente: "0" });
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

describe("permisos en el servidor", () => {
  it("un colaborador solo ve sus proyectos y nunca finanzas ni documentos financieros", async () => {
    const [p, ajeno] = [await proyectoAdjudicado(admin), await proyectoAdjudicado(admin)];
    const col = await e.persona("colaborador");
    await expect(ops.fichaProyecto(col, p.proyectoId)).rejects.toMatchObject({ estadoHttp: 404 });
    await ops.modificarEquipo(admin, p.proyectoId, { usuarioId: col.id });
    expect((await ops.listarProyectos(col)).filas.map((x) => x.id)).toEqual([p.proyectoId]);
    await expect(ops.crearTarea(col, { proyectoId: ajeno.proyectoId, titulo: "Intrusa" })).rejects.toMatchObject({ estadoHttp: 404 });
    await expect(fin.resumenProyecto(col, p.proyectoId)).rejects.toMatchObject({ estadoHttp: 403 });
    await expect(com.listarClientes(col)).rejects.toMatchObject({ estadoHttp: 403 });
    const doc = await subirArchivo(admin, { titulo: "Cartola", ambito: "finanzas", proyectoId: p.proyectoId }, { nombre: "c.pdf", tipoMime: "application/pdf", datos: Buffer.from("x") });
    expect((await listarDocumentos(col, { proyectoId: p.proyectoId })).total).toBe(0);
    await expect(abrirVersion(col, doc.versionId)).rejects.toMatchObject({ estadoHttp: 404 });
    const actividad = (await listarActividad(col, { proyectoId: p.proyectoId })).filas;
    expect(JSON.stringify(actividad)).not.toContain("119000");
  });
  it("una organización no alcanza los datos de otra", async () => {
    const p = await proyectoAdjudicado(admin);
    const otra = await nuevaOrg();
    await expect(ops.fichaProyecto(otra.admin, p.proyectoId)).rejects.toMatchObject({ estadoHttp: 404 });
    await expect(com.obtenerCliente(otra.admin, p.clienteId)).rejects.toMatchObject({ estadoHttp: 404 });
    await expect(com.crearOportunidad(otra.admin, { clienteId: p.clienteId, nombre: "x" })).rejects.toMatchObject({ estadoHttp: 404 });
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

describe("portal del cliente", () => {
  it("muestra solo lo publicado de proyectos autorizados y se corta al revocar", async () => {
    const [p, ajeno] = [await proyectoAdjudicado(admin), await proyectoAdjudicado(admin)];
    const interno = await subirArchivo(admin, { titulo: "Interno", proyectoId: p.proyectoId }, { nombre: "i.pdf", tipoMime: "application/pdf", datos: Buffer.from("interno") });
    const publico = await subirArchivo(admin, { titulo: "Plano", proyectoId: p.proyectoId }, { nombre: "pl.pdf", tipoMime: "application/pdf", datos: Buffer.from("plano") });
    const deAjeno = await subirArchivo(admin, { titulo: "Ajeno", proyectoId: ajeno.proyectoId }, { nombre: "a.pdf", tipoMime: "application/pdf", datos: Buffer.from("ajeno") });
    const respaldo = await subirArchivo(admin, { titulo: "Cartola", ambito: "finanzas", proyectoId: p.proyectoId }, { nombre: "c.pdf", tipoMime: "application/pdf", datos: Buffer.from("x") });
    const acceso = await portal.crearAcceso(admin, { nombre: "Clienta", correo: "clienta@prueba.test", dias: 30, proyectos: [p.proyectoId] });
    expect(await contar("portal_accesos", sql`token_hash = ${acceso.token}`)).toBe(0);
    const sesion = await portal.canjearAcceso(acceso.token, "1.1.1.1");
    const v = (await portal.leerVisitante(sesion))!;
    expect(await portal.proyectosPublicados(v)).toHaveLength(0);

    const base = { estado: "En desarrollo", resumen: "Avanza según lo previsto." };
    await expect(portal.publicar(admin, p.proyectoId, { ...base, documentos: [respaldo.versionId] })).rejects.toThrow();
    await expect(portal.publicar(admin, p.proyectoId, { ...base, documentos: [deAjeno.versionId] })).rejects.toThrow();
    await portal.publicar(admin, ajeno.proyectoId, { ...base, documentos: [deAjeno.versionId] });
    await portal.publicar(admin, p.proyectoId, { ...base, documentos: [publico.versionId] });
    expect((await portal.proyectosPublicados(v)).map((x) => x.proyecto_id)).toEqual([p.proyectoId]);
    const visto = await portal.proyectoPublicado(v, p.proyectoId);
    expect(visto.documentos.map((d) => d.id)).toEqual([publico.versionId]);
    expect(JSON.stringify(visto)).not.toMatch(/119000|100000|59500/);
    await expect(portal.proyectoPublicado(v, ajeno.proyectoId)).rejects.toMatchObject({ estadoHttp: 404 });
    for (const id of [interno.versionId, deAjeno.versionId, respaldo.versionId]) await expect(portal.abrirDocumentoPublicado(v, id)).rejects.toMatchObject({ estadoHttp: 404 });
    expect((await portal.abrirDocumentoPublicado(v, publico.versionId)).version.nombreArchivo).toBe("pl.pdf");

    await portal.revocarAcceso(admin, acceso.id);
    expect(await portal.leerVisitante(sesion)).toBeNull();
    await expect(portal.canjearAcceso(acceso.token, "1.1.1.1")).rejects.toMatchObject({ estadoHttp: 401 });
  });
  it("la base rechaza autorizar un proyecto de otro cliente", async () => {
    const [p, ajeno] = [await proyectoAdjudicado(admin), await proyectoAdjudicado(admin)];
    await expect(portal.crearAcceso(admin, { nombre: "C", correo: "c@prueba.test", dias: 1, proyectos: [p.proyectoId, ajeno.proyectoId] })).rejects.toMatchObject({ codigo: "validacion" });
    const ac = await portal.crearAcceso(admin, { nombre: "C", correo: "c@prueba.test", dias: 1, proyectos: [p.proyectoId] });
    await expect(bd().insert(t.portalAccesoProyectos).values({ accesoId: ac.id, proyectoId: ajeno.proyectoId, clienteId: p.clienteId })).rejects.toThrow();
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

describe("migración", () => {
  const CSV = `Área,Carpeta,Tablero,ID,Tipo,Visibilidad,Elementos,URL
CARPETA TRIBUTARIA PERSONA,Raíz,ID-0001 PERSONAL,1,Principal,private,3,u
03. OPERACIONES,2.1 PROYECTOS EN DESARROLLO,ID-0201 TORRE NORTE,2,Principal,public,1,u
03. OPERACIONES,2.1 PROYECTOS EN DESARROLLO,ID-0201 TORRE NORTE,3,Principal,public,1,u
03. OPERACIONES,2.2 PROYECTOS TERMINADOS,ID-202 HOTEL SUR,4,Principal,public,1,u
03. OPERACIONES,Raíz,Subelementos de ID-0201 TORRE NORTE,5,Subelementos,public,1,u`;
  const REG = `tablero_id,elemento_id,codigo,nombre,estado
10,100,ID-002E,CLIMATIZACION UNO,ganado
10,101,ID-002E,SUPERMERCADO DOS,ganado
11,102,ID-0202,HOTEL SUR,en_desarrollo`;
  it("detecta conflictos, excluye lo personal y no fusiona ni crea proyectos por sí sola", async () => {
    const x = await nuevaOrg();
    expect(await importar(x.admin, "inv.csv", CSV)).toMatchObject({ registros: 3, excluidas: 2 });
    await importar(x.admin, "reg.csv", REG);
    await expect(importar(x.admin, "inv.csv", CSV)).rejects.toMatchObject({ codigo: "conflicto" });
    const r = await informeConciliacion(x.admin);
    const conflictos = (n: string) => r.grupos.find((g) => g.clave === n)!.conflictos.join("|");
    expect(conflictos("ID-2E")).toMatch(/2 nombres distintos/);
    expect(conflictos("ID-201")).toMatch(/Repetido/);
    expect(conflictos("ID-202")).toMatch(/Estados contradictorios.*fuera del formato/);
    expect((await ops.listarProyectos(x.admin)).total).toBe(0);
    const cl = await com.crearCliente(x.admin, { nombre: "C" });
    const [uno, dos] = r.grupos.find((g) => g.clave === "ID-2E")!.registros;
    await conciliar(x.admin, uno!.id, { accion: "crear", codigo: "ID-002E", nombre: uno!.nombre, clienteId: cl.id, estado: "en_desarrollo" });
    await expect(conciliar(x.admin, dos!.id, { accion: "crear", codigo: "ID-002E", nombre: dos!.nombre, clienteId: cl.id, estado: "en_desarrollo" })).rejects.toMatchObject({ codigo: "conflicto" });
    await conciliar(x.admin, dos!.id, { accion: "crear", codigo: "ID-005E", nombre: dos!.nombre, clienteId: cl.id, estado: "en_desarrollo" });
    expect((await ops.listarProyectos(x.admin)).total).toBe(2);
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
