import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { descifrar } from "@/base/cifrado";
import { codigoEn, pasoEn } from "@/base/totp";
import * as t from "@/datos/esquema";
import { bd, cerrarBd, conBase, crearConexion } from "@/datos/conexion";
import { interpretarPrivilegios, type RolBd, ROLES_BD, TABLAS } from "@/datos/roles";
import { hoy } from "@/dominio/fechas";
import { listarDocumentos } from "@/modulos/documentos";
import * as fin from "@/modulos/finanzas";
import { iniciarSesion, crearUsuario, leerSesion } from "@/modulos/identidad";
import type { Actor } from "@/modulos/nucleo";
import * as ops from "@/modulos/operaciones";
import * as portal from "@/modulos/portal";
import * as sf from "@/modulos/segundofactor";
import * as vistas from "@/modulos/vistas";
import { evaluarAlertasTecnicas } from "@/modulos/soporte";
import { ejecutarSiguiente, encolar, programarPeriodicos } from "@/modulos/trabajos";
import { PREFIJO_ROLES } from "../comun";
import { nuevaOrg, proyectoAdjudicado } from "../escenario";

/** Protege (H1): que cada proceso alcance solo lo suyo en la base, aunque su código falle o sea vulnerado. */
const conexiones = new Map<RolBd, ReturnType<typeof crearConexion>>();
const como = <T>(rol: RolBd, fn: () => Promise<T>) => conBase(conexiones.get(rol)!.db, fn);
const intentar = (rol: RolBd, consulta: string) => conexiones.get(rol)!.pool.query(consulta).then(() => "permitido", (e: { code: string; message: string }) => (e.code === "42501" ? "denegado" : e.message));
let e: Awaited<ReturnType<typeof nuevaOrg>>, admin: Actor;
beforeAll(async () => {
  for (const r of ROLES_BD) conexiones.set(r, crearConexion(Object.assign(new URL(process.env.DATABASE_URL!), { username: `${PREFIJO_ROLES}_${r}`, password: "prueba" }).href, 3));
  e = await nuevaOrg(); admin = e.admin;
});
afterAll(async () => { for (const c of conexiones.values()) await c.pool.end(); await cerrarBd(); });

describe("matriz de privilegios", () => {
  it("clasifica todas las tablas y vistas: una nueva sin decidir hace fallar esta prueba", async () => {
    const reales = (await bd().execute(sql`select table_name as n from information_schema.tables where table_schema = 'public'`)).rows.map((r) => r.n as string);
    expect(Object.keys(TABLAS).sort()).toEqual(reales.sort());
  });
  it("lo concedido en la base es exactamente lo declarado", async () => {
    for (const rol of ["gestion", "worker", "portal"] as const) {
      const r = (await bd().execute(sql`select table_name as t, privilege_type as p from information_schema.table_privileges where grantee = ${`${PREFIJO_ROLES}_${rol}`} and table_schema = 'public'`)).rows as { t: string; p: string }[];
      const esperado = Object.entries(TABLAS).flatMap(([t, x]) => interpretarPrivilegios(x[rol] ?? "").filter((p) => !p.includes("(")).map((p) => `${t} ${p}`));
      expect(r.map((x) => `${x.t} ${x.p}`).sort(), rol).toEqual(esperado.sort());
    }
  });
  it("ningún proceso puede cambiar la estructura, desactivar protecciones ni tomar otro usuario", async () => {
    for (const rol of ROLES_BD) for (const q of ["create table x (a int)", "alter table auditoria disable trigger all", "drop table cobros", "truncate auditoria", "create function f() returns int language sql as 'select 1'"]) expect(`${rol}: ${q} → ${await intentar(rol, q).then((r) => (r === "permitido" ? r : "impedido"))}`).toMatch(/impedido$/);
    for (const rol of ROLES_BD) expect(await intentar(rol, "set role soren")).not.toBe("permitido");
  });
});

describe("qué no puede hacer cada proceso", () => {
  it("el portal no lee proyectos, finanzas, usuarios ni auditoría, ni siquiera con consultas directas", async () => {
    for (const t of ["proyectos", "cuotas", "cobros", "liquidaciones", "gastos", "acuerdos", "flujo_caja", "cuotas_situacion", "usuarios", "sesiones", "credenciales_servicio", "segundos_factores", "codigos_respaldo", "ingresos_pendientes", "auditoria", "tareas", "presupuestos", "comentarios", "documentos", "incidentes"]) expect(`${t}: ${await intentar("portal", `select * from ${t}`)}`).toBe(`${t}: denegado`);
    expect(await intentar("portal", "select correo from portal_accesos")).toBe("denegado");
    expect(await intentar("portal", "select rut from clientes")).toBe("denegado");
    expect(await intentar("portal", "update portal_accesos set revocado_en = null")).toBe("denegado");
  });
  it("el portal no puede escribir en la auditoría haciéndose pasar por alguien de la empresa", async () => {
    const evento = (tipo: string) => `insert into auditoria (organizacion_id, actor_tipo, actor_nombre, accion, entidad, resumen) values ('${e.org.id}', '${tipo}', 'X', 'portal.ingresar', 'portal_acceso', 'x')`;
    expect(await intentar("portal", evento("usuario"))).toBe("denegado");
    expect(await intentar("portal", evento("cliente"))).toBe("permitido");
  });
  it("gestión no borra ni reescribe hechos financieros o auditoría", async () => {
    for (const q of ["delete from cobros", "delete from cuotas", "delete from gastos", "delete from liquidaciones", "delete from auditoria", "update auditoria set resumen = ''", "update cobros set monto = 1", "update cuotas set total_pactado = 1", "update liquidaciones set base_neta = 0", "update cobro_aplicaciones set monto_cobro = 1", "insert into organizaciones (nombre) values ('x')"]) expect(`${q}: ${await intentar("gestion", q)}`).toBe(`${q}: denegado`);
  });
  it("el worker no escribe datos de negocio ni lee cuentas", async () => {
    for (const q of ["insert into cobros default values", "update proyectos set nombre = ''", "update cuotas set fecha_prevista = null", "insert into liquidacion_pagos default values", "select * from usuarios", "select * from segundos_factores", "select * from codigos_respaldo", "update organizaciones set exige_segundo_factor = false", "select * from credenciales_servicio", "insert into auditoria default values", "select token_hash from sesiones"]) expect(`${q}: ${await intentar("worker", q)}`).toBe(`${q}: denegado`);
  });
  it("ni siquiera el dueño de las tablas altera un hecho financiero por descuido", async () => {
    const p = await proyectoAdjudicado(admin), [q] = (await fin.listarCuotas(admin, { proyectoId: p.proyectoId })).filas;
    const c = await fin.registrarCobro(admin, { fecha: hoy(), moneda: "CLP", origen: "Transferencia", referencia: `D-${p.codigo}`, aplicaciones: [{ cuotaId: q!.id, monto: "1000" }] });
    for (const x of [sql`delete from cobros where id = ${c.id}`, sql`update cobro_aplicaciones set monto_cobro = 1 where cobro_id = ${c.id}`, sql`delete from cuotas where id = ${q!.id}`, sql`update cuotas set total_pactado = 1 where id = ${q!.id}`, sql`truncate cobros cascade`]) await expect(bd().execute(x)).rejects.toThrow();
  });
});

describe("cada proceso puede hacer todo su trabajo con su propio usuario", () => {
  it("gestión guarda, cambia y elimina una vista", async () => {
    await como("gestion", async () => {
      const c = { forma: "tabla", busqueda: "", filtros: {}, orden: null, agrupar: null, ocultas: [] }, { id } = await vistas.crearVista(admin, "clientes", { nombre: "Prueba", equipo: true }, c);
      await vistas.guardarVista(admin, id, 1, c); await vistas.actualizarVista(admin, id, { nombre: "Otra" }); await vistas.eliminarVista(admin, id);
    });
  });
  it("gestión activa, usa, cambia y restablece un segundo factor", async () => {
    await como("gestion", async () => {
      const correo = `${randomUUID()}@prueba.test`, u = await crearUsuario(admin, { correo, nombre: "Persona", roles: ["colaborador"] }), { token } = await iniciarSesion(correo, u.claveInicial, "127.0.0.1"), { actor } = (await leerSesion(token))!;
      await sf.preparar(actor, {});
      const secreto = descifrar((await bd().select().from(t.segundosFactores).where(eq(t.segundosFactores.usuarioId, u.id)))[0]!.nuevo!, u.id);
      const { codigos } = await sf.activar(actor, { codigo: codigoEn(secreto, pasoEn(Date.now())) }, token), pendiente = await iniciarSesion(correo, u.claveInicial, "127.0.0.1");
      expect(await leerSesion(await sf.completarIngreso(pendiente.token, { codigo: codigos[0] }, "127.0.0.1"))).not.toBeNull();
      await sf.renovarCodigos(actor, { codigo: codigos[1] });
      await sf.restablecer(admin, u.id);
      await sf.definirExigencia(admin, false); await sf.definirExigencia(admin, true);
    });
  });
  it("gestión recorre el flujo completo, desde la cuenta hasta la publicación y la liquidación", async () => {
    await como("gestion", async () => {
      const correo = `${randomUUID()}@prueba.test`, u = await crearUsuario(admin, { correo, nombre: "Persona", roles: ["colaborador"] });
      expect(await leerSesion((await iniciarSesion(correo, u.claveInicial, "127.0.0.1")).token)).not.toBeNull();
      const p = await proyectoAdjudicado(admin), { tareas } = await ops.planDe(admin, p.proyectoId), [q] = (await fin.listarCuotas(admin, { proyectoId: p.proyectoId })).filas;
      await ops.cambiarEstadoTarea(admin, tareas.find((t) => t.titulo === "Memoria")!.id, "en_curso");
      await fin.reprogramarCuota(admin, q!.id, { fechaPrevista: "2027-01-15", motivo: "Acordado" });
      const socio = await fin.crearParticipante(admin, { nombre: `S-${p.codigo}`, tipo: "persona" });
      await fin.crearAcuerdo(admin, p.proyectoId, { vigenteDesde: "2026-01-01", partes: [{ participanteId: socio.id, porcentaje: "100" }] });
      await fin.registrarCobro(admin, { fecha: hoy(), moneda: "CLP", origen: "Transferencia", referencia: `R-${p.codigo}`, aplicaciones: [{ cuotaId: q!.id, monto: "1000" }] });
      const [c] = (await fin.listarCobros(admin, { proyectoId: p.proyectoId })).filas;
      await fin.distribuirCobro(admin, c!.aplicacion_id);
      const [parte] = (await fin.listarLiquidaciones(admin, { proyectoId: p.proyectoId })).filas;
      await fin.pagarParticipante(admin, parte!.id, { fecha: hoy(), monto: "100", referencia: "T1" });
      await fin.crearGasto(admin, { tipo: "fijo", concepto: "Licencia", moneda: "CLP", monto: "1000", fecha: hoy() });
      expect((await listarDocumentos(admin, { oportunidadId: p.oportunidadId })).total).toBe(1);
      await portal.publicar(admin, p.proyectoId, { estado: "En desarrollo", resumen: "Avance", avance: "Memoria lista", hitos: [], entregables: [], documentos: [] });
    });
  });
  it("el portal ingresa, muestra lo publicado y cierra sesión", async () => {
    const p = await proyectoAdjudicado(admin);
    await portal.publicar(admin, p.proyectoId, { estado: "En desarrollo", resumen: "Avance visible", avance: "Memoria lista", hitos: [], entregables: [], documentos: [] });
    const { token } = await portal.crearAcceso(admin, { nombre: "Cliente", correo: "c@prueba.test", dias: 10, proyectos: [p.proyectoId] });
    await como("portal", async () => {
      const sesion = await portal.canjearAcceso(token, "127.0.0.1"), v = (await portal.leerVisitante(sesion))!;
      expect(await portal.proyectosPublicados(v)).toHaveLength(1);
      expect((await portal.proyectoPublicado(v, p.proyectoId)).contenido).toMatchObject({ resumen: "Avance visible" });
      await portal.cerrarSesionPortal(sesion);
      expect(await portal.leerVisitante(sesion)).toBeNull();
    });
  });
  it("el worker programa, ejecuta, limpia y supervisa", async () => {
    await como("worker", async () => {
      await programarPeriodicos();
      await encolar({ tipo: "mantenimiento.limpiar", clave: `infra:${randomUUID()}` });
      while (await ejecutarSiguiente()) { /* hasta vaciar la cola */ }
      expect(await evaluarAlertasTecnicas([{ clave: "disco_critico", detalle: "3 % libre" }])).toMatchObject({ nuevas: 1 });
      await evaluarAlertasTecnicas();
    });
    const estados = (await bd().execute(sql`select tipo, estado, ultimo_error from trabajos where estado <> 'correcto'`)).rows;
    expect(estados).toEqual([]);
  });
  it("el usuario de respaldo copia la base completa y no puede modificarla", async () => {
    expect(await intentar("respaldo", "select count(*) from cobros")).toBe("permitido");
    expect(await intentar("respaldo", "insert into respaldos (tipo, correcto) values ('respaldo', true)")).toBe("permitido");
    expect(await intentar("respaldo", "delete from respaldos")).toBe("denegado");
    // La copia real: pg_dump también lee secuencias y el historial de migraciones.
    const url = Object.assign(new URL(process.env.DATABASE_URL!), { username: `${PREFIJO_ROLES}_respaldo`, password: "prueba" });
    expect(execFileSync("pg_dump", ["-Fc", url.href]).length).toBeGreaterThan(10_000);
  });
});
it("una conexión rechazada se informa como base no disponible, sin mostrar la dirección", async () => {
  const { clasificar } = await import("@/observabilidad/clasificar"), sinBase = new pg.Client({ connectionString: "postgres://x:clave-secreta@127.0.0.1:1/x" });
  const error = await sinBase.connect().catch((x) => x);
  expect(clasificar(error)).toMatchObject({ codigo: "base_no_disponible", tecnico: true });
  expect(JSON.stringify(clasificar(error))).not.toContain("clave-secreta");
});
