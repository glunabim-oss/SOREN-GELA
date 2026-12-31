import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import { sql } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { bd, cerrarBd } from "@/datos/conexion";
import * as t from "@/datos/esquema";
import { hoy } from "@/dominio/fechas";
import { abrirVersion, subirArchivo } from "@/modulos/documentos";
import * as fin from "@/modulos/finanzas";
import { informarFallo, latir } from "@/modulos/incidentes";
import type { Actor } from "@/modulos/nucleo";
import * as sop from "@/modulos/soporte";
import { ejecutarSiguiente, encolar, resolverTrabajo } from "@/modulos/trabajos";
import { enContexto } from "@/observabilidad/contexto";
import { describirError, registrar, sanear } from "@/observabilidad/registro";
import { nuevaOrg, proyectoAdjudicado } from "../escenario";

/** Protege: que cualquier resultado o fallo pueda seguirse de punta a punta, y que el registro no filtre datos. */
let admin: Actor, e: Awaited<ReturnType<typeof nuevaOrg>>;
beforeAll(async () => { e = await nuevaOrg(); admin = e.admin; });
afterAll(cerrarBd);
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });
const filas = async <T>(q: ReturnType<typeof sql>) => (await bd().execute(q)).rows as T[];
/** Vacía la cola de otras pruebas del mismo arnés para que el siguiente trabajo sea el propio. */
const despejar = () => bd().execute(sql`update trabajos set estado = 'descartado' where estado in ('en_cola','ejecutando')`);

describe("correlación", () => {
  it("une solicitud, operación, auditoría, trabajo, intentos e incidente", async () => {
    await despejar();
    const correlacion = randomUUID();
    const p = await enContexto({ correlacion, superficie: "gestion" }, () => proyectoAdjudicado(admin));
    const eventos = await filas<{ operacion: string }>(sql`select operacion from auditoria where correlacion = ${correlacion}`);
    expect(eventos.map((x) => x.operacion)).toEqual(expect.arrayContaining(["comercial.aprobarPresupuesto", "adjudicacion.adjudicar"]));
    await ejecutarSiguiente({ "alertas.evaluar": async () => { throw new Error("falla simulada 123"); } });
    const [i] = await filas<{ resultado: string; codigo_error: string }>(sql`select i.resultado, i.codigo_error from trabajo_intentos i join trabajos j on j.id = i.trabajo_id where j.correlacion = ${correlacion}`);
    expect(i).toEqual({ resultado: "error", codigo_error: "interno" });
    const r = (await sop.rastrear(admin, correlacion.slice(0, 8)))!;
    expect(r.eventos.length).toBe(eventos.length); expect(r.trabajos).toHaveLength(1); expect(r.incidentes).toHaveLength(1);
    expect(p.codigo).toBeTruthy();
  });
  it("cada operación deja una línea con duración, resultado, versión y registros, sin los datos enviados", async () => {
    vi.stubEnv("REGISTRO_NIVEL", "info");
    const lineas: string[] = [];
    vi.spyOn(process.stdout, "write").mockImplementation((x) => { lineas.push(String(x)); return true; });
    await fin.crearGasto(admin, { tipo: "fijo", concepto: "Concepto reservado", moneda: "CLP", monto: "98765", fecha: hoy() });
    vi.restoreAllMocks();
    const linea = lineas.map((x) => JSON.parse(x)).find((x) => x.operacion === "finanzas.crearGasto")!;
    expect(linea).toMatchObject({ evento: "operacion", resultado: "correcto", actorTipo: "usuario", ambiente: "pruebas", acciones: ["gasto.crear"] });
    expect(linea.ms).toBeGreaterThanOrEqual(0); expect(linea.registros[0]).toMatch(/^gasto:/);
    expect(lineas.join("")).not.toMatch(/reservado|98765/);
  });
});

it("una descarga deja anotado qué archivo se entregó, sin su nombre", async () => {
  const p = await proyectoAdjudicado(admin), d = await subirArchivo(admin, { titulo: "Reservado", ambito: "proyecto", categoria: "plano", proyectoId: p.proyectoId }, { nombre: "reservado.pdf", tipoMime: "application/pdf", datos: Buffer.from("x") });
  vi.stubEnv("REGISTRO_NIVEL", "info"); const lineas: string[] = [];
  vi.spyOn(process.stdout, "write").mockImplementation((x) => { lineas.push(String(x)); return true; });
  await abrirVersion(admin, d.versionId); vi.restoreAllMocks();
  expect(JSON.parse(lineas.find((x) => x.includes("documentos.abrirVersion"))!)).toMatchObject({ actor: admin.id, registros: [`documento_version:${d.versionId}`] });
  expect(lineas.join("")).not.toMatch(/reservado/i);
});

describe("saneado", () => {
  it("omite credenciales, enlaces de acceso, correos y claves aunque lleguen por error", () => {
    const token = "Zk3".repeat(15), x = JSON.stringify(sanear({ claveNueva: "abc", cookie: "x=1", anidado: { Authorization: "Bearer abc" }, texto: `postgres://soren:secreta@bd/x Bearer abc.def /portal/acceso/${token} persona@empresa.cl soren_0123456789ab_XyZ ${token}`, id: "3f9a21bc-0000-4000-8000-000000000001" }));
    for (const malo of ["abc", "x=1", "secreta", token, "persona@", "XyZ"]) expect(x).not.toContain(malo);
    expect(x).toContain("3f9a21bc-0000-4000-8000-000000000001");
  });
  it("un error de la base se describe sin la consulta ni sus valores", async () => {
    const error = await bd().insert(t.usuarios).values({ correo: "secreto@prueba.test", nombre: "Nombre Reservado", claveHash: null as never }).catch((x) => x);
    expect(String(error.message)).toContain("secreto@prueba.test"); // así llega de la librería
    const d = JSON.stringify(describirError(error));
    expect(d).not.toMatch(/secreto@|Reservado|insert into/i); expect(d).toContain("23502");
  });
  it("registrar no falla con datos raros", () => { vi.stubEnv("REGISTRO_NIVEL", "info"); const w = vi.spyOn(process.stdout, "write").mockReturnValue(true); const c: Record<string, unknown> = { n: 1n }; c.yo = c; expect(() => registrar("info", "x", c)).not.toThrow(); expect(w).toHaveBeenCalled(); });
});

describe("incidentes", () => {
  it("agrupa el mismo fallo, ignora los rechazos previstos y se atiende con constancia", async () => {
    const antes = (await filas<{ n: number }>(sql`select count(*)::int as n from incidentes`))[0]!.n;
    for (const n of [1, 2, 3]) await informarFallo(new Error(`No abre el archivo ${n}`), { operacion: "prueba" });
    await informarFallo(await fin.obtenerCuota(admin, randomUUID()).catch((x) => x));
    const nuevos = await filas<{ id: string; ocurrencias: number }>(sql`select id, ocurrencias from incidentes where operacion = 'prueba'`);
    expect(nuevos).toMatchObject([{ ocurrencias: 3 }]);
    expect((await filas<{ n: number }>(sql`select count(*)::int as n from incidentes`))[0]!.n).toBe(antes + 1);
    await sop.atenderIncidente(admin, nuevos[0]!.id, { nota: "Corregido" });
    await expect(sop.atenderIncidente(admin, nuevos[0]!.id, { nota: "Otra vez" })).rejects.toMatchObject({ codigo: "no_encontrado" });
    await informarFallo(new Error("No abre el archivo 9"), { operacion: "prueba" });
    expect(await filas(sql`select id from incidentes where operacion = 'prueba'`)).toHaveLength(2);
  });
});

describe("soporte", () => {
  it("su rol ve lo técnico y nada del negocio", async () => {
    const soporte = await e.persona("soporte");
    const panel = await sop.panelSoporte(soporte), paquete = await sop.generarPaquete(soporte);
    expect(panel.consistencia.length).toBeGreaterThan(5);
    for (const f of [() => fin.listarCuotas(soporte), () => fin.flujoCaja(soporte, { desde: "2026-01-01", hasta: "2027-01-01" })]) await expect(f()).rejects.toMatchObject({ codigo: "sin_permiso" });
    for (const rol of ["direccion", "finanzas", "operaciones"] as const) await expect(sop.panelSoporte(await e.persona(rol))).rejects.toMatchObject({ codigo: "sin_permiso" });
    expect(paquete.nombre).toMatch(/^soren-diagnostico-/);
  });
  it("el paquete no contiene secretos, clientes, correos ni importes", async () => {
    vi.stubEnv("S3_SECRET_ACCESS_KEY", "s3-muy-secreta"); vi.stubEnv("SOPORTE_TOKEN", "t".repeat(40));
    await proyectoAdjudicado(admin);
    const { contenido } = await sop.generarPaquete(admin), url = new URL(process.env.DATABASE_URL!);
    const clientes = (await filas<{ nombre: string }>(sql`select nombre from clientes`)).map((x) => x.nombre);
    for (const malo of ["s3-muy-secreta", "t".repeat(40), `:${url.password}@`, "@prueba.test", "Climatización", "119000", ...clientes]) expect(contenido).not.toContain(malo);
    expect(JSON.parse(contenido).configuracion).toMatchObject({ "define soporte token": true });
  });
  it("limita a tres los reintentos manuales y después exige investigar", async () => {
    await despejar();
    const clave = randomUUID(); await encolar({ tipo: "alertas.evaluar", organizacionId: admin.organizacionId, clave });
    const [j] = await filas<{ id: string }>(sql`update trabajos set max_intentos = 1 where clave_idempotencia = ${clave} returning id`);
    const falla = { "alertas.evaluar": async () => { throw new Error("no"); } };
    for (let i = 0; i < 3; i++) { await ejecutarSiguiente(falla); await resolverTrabajo(admin, j!.id, "reintentar"); }
    await ejecutarSiguiente(falla);
    await expect(resolverTrabajo(admin, j!.id, "reintentar")).rejects.toMatchObject({ codigo: "limite_reintentos" });
    await expect(resolverTrabajo(await e.persona("soporte"), j!.id, "descartar")).rejects.toMatchObject({ codigo: "sin_permiso" });
    expect(await filas(sql`select 1 from trabajo_intentos where trabajo_id = ${j!.id}`)).toHaveLength(4);
  });
});

describe("alertas técnicas", () => {
  const base = (x: Partial<sop.EstadoTecnico> = {}): sop.EstadoTecnico => ({ instalacion: { version: "1", revision: "x", ambiente: "produccion" }, cola: { en_cola: 0, ejecutando: 0, revision_manual: 0, espera_segundos: 0 }, incidentesAbiertos: 0, baseMb: 1, esquema: { base: 6, codigo: 6, ultima: "x" }, despliegue: { estado: "instalada", version: "1", minutos: 99 },
    respaldo: { ultimo: "x", horas: 3, externo_horas: 3, restauracion: "x", restauracion_dias: 2 }, procesos: (["worker", "gestion", "portal"] as const).map((tipo) => ({ id: tipo, tipo, version: "1", revision: "x", ambiente: "produccion", iniciado: "x", segundos: 20, detenido: null, detalle: {} })), ...x });
  const claves = (x: sop.EstadoTecnico, extra = {}) => sop.condiciones(x, extra).map((c) => c.clave);
  it("un sistema sano no alerta y cada condición se detecta", () => {
    expect(claves(base())).toEqual([]);
    const con = (detalle: object, segundos = 20) => base({ procesos: base().procesos.map((p) => ({ ...p, segundos: p.tipo === "gestion" ? 1 : segundos, detalle: p.tipo === "gestion" ? detalle : {} })) });
    const disco = (libreMb: number) => con({ recursos: { memoriaProcesoMb: 1, memoriaTotalMb: 100, memoriaLibreMb: 50, carga: 0, nucleos: 2, disco: { totalMb: 100, libreMb } } });
    expect(claves(disco(14))).toEqual(["disco_bajo"]); expect(claves(disco(4))).toEqual(["disco_critico"]);
    expect(claves(con({ almacen: false }))).toEqual(["almacen_no_disponible"]);
    expect(claves(con({}, 500))).toEqual(["proceso_worker", "proceso_portal"]);
    expect(claves(con({ solicitudes: { solicitudes: 60, fallos: 5, p95Ms: 4000 } }))).toEqual(["tasa_de_fallos", "respuesta_lenta"]);
    expect(claves(base({ respaldo: { ultimo: null, horas: null, externo_horas: null, restauracion: null, restauracion_dias: null } }))).toEqual(["respaldo_atrasado", "respaldo_solo_local", "restauracion_sin_verificar"]);
    expect(claves(base({ cola: { en_cola: 1, ejecutando: 0, revision_manual: 2, espera_segundos: 700 } }))).toEqual(["cola_atrasada", "trabajos_en_revision"]);
    expect(claves(base(), { inconsistencias: 1, repetidos: 1, arranques: [{ tipo: "worker", n: 4 }] })).toEqual(["reinicios_repetidos", "fallo_repetido", "datos_inconsistentes"]);
  });
  it("espera el periodo, agrupa en un aviso, no lo repite y anuncia la recuperación", async () => {
    const avisos: string[] = []; let servidor!: Server;
    const url = await new Promise<string>((ok) => { servidor = createServer((q, r) => { let c = ""; q.on("data", (x) => (c += x)); q.on("end", () => { avisos.push(JSON.parse(c).text); r.end(); }); }).listen(0, "127.0.0.1", () => ok(`http://127.0.0.1:${(servidor.address() as { port: number }).port}`)); });
    try {
      vi.stubEnv("AVISOS_WEBHOOK", url);
      const dos = [{ clave: "disco_critico", detalle: "3 % libre" }, { clave: "trabajos_en_revision", detalle: "2 en revisión" }, { clave: "memoria_baja", detalle: "10 MB" }] as const;
      expect((await sop.evaluarAlertasTecnicas([...dos])).nuevas).toBe(2); // la de memoria todavía no cumple su periodo
      await sop.evaluarAlertasTecnicas([...dos]);
      expect(avisos).toHaveLength(1); expect(avisos[0]).toMatch(/disco[\s\S]*reintentos/i);
      await bd().execute(sql`update alertas_tecnicas set observada_en = now() - interval '11 minutes' where clave = 'memoria_baja'`);
      expect((await sop.evaluarAlertasTecnicas([...dos])).nuevas).toBe(1);
      expect((await sop.evaluarAlertasTecnicas([])).recuperadas).toBe(3);
      expect(avisos).toHaveLength(3); expect(avisos[2]).toContain("[recuperada]");
    } finally { servidor.close(); }
  });
  it("un canal caído no pierde la alerta: queda abierta y se avisa después", async () => {
    vi.stubEnv("AVISOS_WEBHOOK", "http://127.0.0.1:1/x");
    await expect(sop.evaluarAlertasTecnicas([{ clave: "disco_critico", detalle: "2 % libre" }])).rejects.toMatchObject({ dependencia: "avisos" });
    expect(await filas(sql`select 1 from alertas_tecnicas where clave = 'disco_critico' and resuelta_en is null and avisada_en is null`)).toHaveLength(1);
    await bd().execute(sql`delete from alertas_tecnicas`);
  });
  it("el latido se actualiza en la misma fila y aparece en el estado", async () => {
    await latir("gestion", { almacen: true }); await latir("gestion", { almacen: false });
    expect((await sop.estadoTecnico()).procesos.filter((p) => p.tipo === "gestion")).toMatchObject([{ detalle: { almacen: false } }]);
    expect(await sop.metricasPrometheus()).toMatch(/soren_latido_segundos\{proceso="gestion"\} \d+/);
  });
});
