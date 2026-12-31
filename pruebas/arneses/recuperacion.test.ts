import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bd, cerrarBd, conBase, crearConexion } from "@/datos/conexion";
import { hoy } from "@/dominio/fechas";
import type { Almacen } from "@/integraciones/almacen";
import { sustituirAlmacen } from "@/integraciones/almacen";
import { comprobarConsistencia } from "@/modulos/consistencia";
import { abrirVersion, subirArchivo } from "@/modulos/documentos";
import * as fin from "@/modulos/finanzas";
import { unaVez } from "@/modulos/idempotencia";
import { actualizarMembresia, crearUsuario, iniciarSesion, leerSesion } from "@/modulos/identidad";
import type { Actor } from "@/modulos/nucleo";
import * as ops from "@/modulos/operaciones";
import { ejecutarSiguiente, encolar } from "@/modulos/trabajos";
import { nuevaOrg, proyectoAdjudicado } from "../escenario";

/** Protege: que un fallo a mitad de camino no deje datos a medias y que un respaldo sirva. Todo con datos sintéticos. */
let admin: Actor;
beforeAll(async () => { admin = (await nuevaOrg()).admin; });
afterAll(cerrarBd);
const contar = async (q: ReturnType<typeof sql>) => Number((await bd().execute(q)).rows[0]!.n);
const archivo = { nombre: "plano.pdf", tipoMime: "application/pdf", datos: Buffer.from("contenido") };
const caido: Almacen = { guardar: async () => { throw Object.assign(new Error("connect ECONNREFUSED 10.0.0.9"), { code: "ECONNREFUSED" }); }, abrir: async () => { throw new Error("x"); }, borrar: async () => { throw new Error("x"); }, comprobar: async () => { throw new Error("x"); } };

describe("almacenamiento no disponible", () => {
  it("no deja un documento sin archivo, lo dice claro y el resto sigue funcionando", async () => {
    const p = await proyectoAdjudicado(admin), datos = { titulo: "Plano", ambito: "proyecto", categoria: "plano", proyectoId: p.proyectoId }, donde = sql`select count(*) as n from documentos where proyecto_id = ${p.proyectoId}`;
    const reponer = sustituirAlmacen(caido);
    try {
      const e = await subirArchivo(admin, datos, archivo).catch((x) => x);
      expect(e).toMatchObject({ codigo: "almacen_no_disponible", dependencia: "almacen", estadoHttp: 503 });
      expect(e.message).not.toContain("10.0.0.9");
      expect(await contar(donde)).toBe(0);
      await ops.crearTarea(admin, { proyectoId: p.proyectoId, titulo: "Sigue funcionando" });
    } finally { reponer(); }
    await subirArchivo(admin, datos, archivo);
    expect(await contar(donde)).toBe(1);
  });
  it("si falla el registro después de guardar, el archivo se retira", async () => {
    const p = await proyectoAdjudicado(admin), cuantos = () => readdirSync(process.env.ALMACEN_DIRECTORIO!, { recursive: true, withFileTypes: true }).filter((x) => x.isFile()).length, antes = cuantos();
    await expect(subirArchivo({ ...admin, id: randomUUID() }, { titulo: "X", ambito: "proyecto", categoria: "plano", proyectoId: p.proyectoId }, archivo)).rejects.toThrow();
    expect(cuantos()).toBe(antes);
  });
  it("un archivo que falta se distingue de un proveedor caído", async () => {
    const p = await proyectoAdjudicado(admin), d = await subirArchivo(admin, { titulo: "Y", ambito: "proyecto", categoria: "plano", proyectoId: p.proyectoId }, archivo);
    const reponer = sustituirAlmacen({ ...caido, abrir: async () => { throw Object.assign(new Error("x"), { name: "NoSuchKey" }); } });
    try { await expect(abrirVersion(admin, d.versionId)).rejects.toMatchObject({ codigo: "archivo_ausente" }); } finally { reponer(); }
  });
});

describe("transacción rechazada", () => {
  it("un cobro que falla en su segunda parte no deja la primera", async () => {
    const p = await proyectoAdjudicado(admin), [a, b] = (await fin.listarCuotas(admin, { proyectoId: p.proyectoId })).filas, ref = `P-${p.codigo}`;
    await expect(fin.registrarCobro(admin, { fecha: hoy(), moneda: "CLP", origen: "Transferencia", referencia: ref, aplicaciones: [{ cuotaId: a!.id, monto: "1000" }, { cuotaId: b!.id, monto: "999999999" }] })).rejects.toThrow();
    expect(await contar(sql`select count(*) as n from cobros where referencia = ${ref}`)).toBe(0);
    expect((await fin.obtenerCuota(admin, a!.id)).cobrado).toBe("0.0000");
  });
  it("un bloqueo mutuo se informa como repetible", async () => {
    const { clasificar } = await import("@/observabilidad/clasificar");
    expect(clasificar(Object.assign(new Error("x"), { cause: Object.assign(new Error("deadlock detected"), { code: "40P01" }) }))).toMatchObject({ codigo: "transaccion_rechazada", tecnico: true });
  });
});

describe("interrupciones", () => {
  it("un trabajo cuyo proceso murió se retoma una sola vez y su intento queda como interrumpido", async () => {
    await bd().execute(sql`update trabajos set estado = 'descartado' where estado in ('en_cola','ejecutando')`);
    const clave = randomUUID(); await encolar({ tipo: "alertas.evaluar", organizacionId: admin.organizacionId, clave });
    // Así queda la base cuando el worker muere a mitad: tomado, con bloqueo vencido y su intento sin cerrar.
    await bd().execute(sql`with j as (update trabajos set estado = 'ejecutando', intentos = 1, bloqueado_hasta = now() - interval '1 minute' where clave_idempotencia = ${clave} returning id) insert into trabajo_intentos (trabajo_id, numero, proceso, version) select id, 1, 'worker:caido', 'x' from j`);
    let veces = 0; const m = { "alertas.evaluar": async () => { veces++; return "listo"; } };
    await ejecutarSiguiente(m); await ejecutarSiguiente(m);
    expect(veces).toBe(1);
    expect((await bd().execute(sql`select i.resultado from trabajo_intentos i join trabajos j on j.id = i.trabajo_id where clave_idempotencia = ${clave} order by i.numero`)).rows).toEqual([{ resultado: "interrumpido" }, { resultado: "correcto" }]);
  });
  it("tras reiniciar el proceso, repetir una escritura devuelve la respuesta original", async () => {
    let veces = 0; const clave = randomUUID(), pedir = () => unaVez(admin, clave, "igual", 201, async () => ({ n: ++veces }));
    expect(await pedir()).toMatchObject({ cuerpo: { n: 1 }, repetida: false });
    await cerrarBd(); // la siguiente consulta abre conexiones nuevas, como un proceso recién arrancado
    expect(await pedir()).toMatchObject({ cuerpo: { n: 1 }, estado: 201, repetida: true });
    expect(veces).toBe(1);
  });
  it("una operación que falla no gasta la clave: se puede corregir y repetir", async () => {
    const clave = randomUUID();
    await expect(unaVez(admin, clave, "a", 201, async () => { throw new Error("cae"); })).rejects.toThrow("cae");
    expect(await unaVez(admin, clave, "a", 201, async () => ({ ok: true }))).toMatchObject({ repetida: false });
  });
  it("desactivar una cuenta corta su sesión de inmediato", async () => {
    const correo = `${randomUUID()}@prueba.test`, u = await crearUsuario(admin, { correo, nombre: "Se va", roles: ["colaborador"] }), { token } = await iniciarSesion(correo, u.claveInicial, "127.0.0.1");
    expect(await leerSesion(token)).not.toBeNull();
    await actualizarMembresia(admin, { usuarioId: u.id, roles: ["colaborador"], activa: false });
    expect(await leerSesion(token)).toBeNull();
  });
});

describe("respaldo y restauración", () => {
  it("una copia restaurada conserva registros, protecciones y cuadratura", async () => {
    const p = await proyectoAdjudicado(admin), [q] = (await fin.listarCuotas(admin, { proyectoId: p.proyectoId })).filas;
    await fin.registrarCobro(admin, { fecha: hoy(), moneda: "CLP", origen: "Transferencia", referencia: `B-${p.codigo}`, aplicaciones: [{ cuotaId: q!.id, monto: "1000" }] });
    const url = process.env.DATABASE_URL!, destino = new URL(url), copia = path.join(mkdtempSync(path.join(tmpdir(), "soren-respaldo-")), "x.dump"); destino.pathname += "_restaurada";
    const nombre = pg.escapeIdentifier(destino.pathname.slice(1)), tablas = ["proyectos", "cuotas", "cobros", "cobro_aplicaciones", "tareas", "auditoria"];
    const totales = () => bd().execute(sql.raw(`select ${tablas.map((x) => `(select count(*)::int from ${x}) as ${x}`).join(", ")}`)).then((r) => r.rows[0]);
    await bd().execute(sql.raw(`drop database if exists ${nombre} with (force)`)); await bd().execute(sql.raw(`create database ${nombre}`));
    execFileSync("pg_dump", ["-Fc", "-f", copia, url]); execFileSync("pg_restore", ["--no-owner", "--exit-on-error", "--single-transaction", "-d", destino.href, copia]);
    const r = crearConexion(destino.href, 2);
    try {
      const original = await totales();
      await conBase(r.db, async () => {
        expect(await totales()).toEqual(original);
        expect((await comprobarConsistencia()).filter((x) => x.casos)).toEqual([]);
        await expect(bd().execute(sql`delete from auditoria`)).rejects.toThrow();
      });
    } finally { await r.pool.end(); await bd().execute(sql.raw(`drop database ${nombre} with (force)`)); }
  });
});
describe("consistencia", () => {
  it("detecta datos contradictorios, no los corrige y no revela importes", async () => {
    const p = await proyectoAdjudicado(admin);
    // Solo saltándose la aplicación puede quedar así: es lo que la comprobación debe encontrar.
    await bd().execute(sql`update proyectos set estado = 'terminado' where id = ${p.proyectoId}`);
    const casos = (await comprobarConsistencia()).filter((x) => x.casos);
    expect(casos).toMatchObject([{ clave: "terminado_con_tareas", casos: 1, ejemplos: [p.proyectoId] }]);
    expect((await bd().execute(sql`select estado from proyectos where id = ${p.proyectoId}`)).rows).toEqual([{ estado: "terminado" }]);
  });
});
