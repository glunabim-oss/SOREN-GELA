import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { nuevaOrg, proyectoAdjudicado } from "../escenario";
import { GET as clientes } from "@/app/api/v1/clientes/route";
import { POST as proponer } from "@/app/api/v1/propuestas/route";
import { GET as cuotas } from "@/app/api/v1/proyectos/[id]/cuotas/route";
import { GET as finanzas } from "@/app/api/v1/proyectos/[id]/finanzas/route";
import { GET as proyecto } from "@/app/api/v1/proyectos/[id]/route";
import { GET as tareas, POST as crearTarea } from "@/app/api/v1/proyectos/[id]/tareas/route";
import { sha256 } from "@/base/huella";
import { bd } from "@/datos/conexion";
import * as t from "@/datos/esquema";
import { listarDocumentos } from "@/modulos/documentos";
import { listarCuotas } from "@/modulos/finanzas";
import { crearCredencial, revocarCredencial } from "@/modulos/identidad";
import type { Actor } from "@/modulos/nucleo";

/** Protege: la API que usa LIV, por HTTP y con credenciales reales. */
vi.mock("server-only", () => ({}));
type Manejador = (r: Request, c: { params: Promise<never> }) => Promise<Response>;
const pedir = (m: unknown, o: { auth?: string; cookie?: string; params?: object; cuerpo?: unknown; clave?: string; origen?: string } = {}) => (m as Manejador)(new Request("http://localhost:3000/api/v1/x", {
  method: o.cuerpo === undefined ? "GET" : "POST", body: o.cuerpo === undefined ? undefined : JSON.stringify(o.cuerpo),
  headers: { ...(o.auth && { authorization: `Bearer ${o.auth}` }), ...(o.cookie && { cookie: `soren_gestion=${o.cookie}` }), ...(o.clave && { "idempotency-key": o.clave }), ...(o.origen && { origin: o.origen }) },
}), { params: Promise.resolve(o.params ?? {}) as Promise<never> });

let admin: Actor, p: Awaited<ReturnType<typeof proyectoAdjudicado>>, ajeno: Awaited<ReturnType<typeof proyectoAdjudicado>>, liv: { secreto: string; id: string }, lector: string, colaborador: string;
const sesion = async (a: Actor, conFactor = true) => {
  const token = randomUUID();
  // Como quedaría tras ingresar con clave y código.
  if (conFactor) await bd().execute(sql`insert into segundos_factores (usuario_id, secreto, activado_en, ultimo_paso) values (${a.id}, 'x', now(), 0) on conflict do nothing`);
  await bd().execute(sql`insert into sesiones (usuario_id, organizacion_id, token_hash, con_segundo_factor, expira_en) values (${a.id}, ${a.organizacionId}, ${sha256(token)}, ${conFactor}, now() + interval '1 hour')`);
  return token;
};
beforeAll(async () => {
  const o = await nuevaOrg(), otra = await nuevaOrg();
  admin = o.admin; p = await proyectoAdjudicado(admin); ajeno = await proyectoAdjudicado(otra.admin);
  liv = await crearCredencial(admin, { nombre: "LIV", permisos: ["proyectos.leer", "proyectos.leer_todos", "tareas.editar", "finanzas.leer", "propuestas.crear"], dias: 30 });
  lector = (await crearCredencial(admin, { nombre: "Lector", permisos: ["proyectos.leer", "proyectos.leer_todos"], dias: 30 })).secreto;
  colaborador = await sesion(await o.persona("colaborador"));
});

describe("acceso por HTTP", () => {
  it("rechaza sin credencial o con una inventada", async () => {
    expect((await pedir(clientes)).status).toBe(401);
    expect((await pedir(clientes, { auth: "soren_x_inventada" })).status).toBe(401);
  });
  it("una credencial solo llega hasta su alcance", async () => {
    expect((await pedir(proyecto, { auth: lector, params: { id: p.proyectoId } })).status).toBe(200);
    for (const m of [finanzas, cuotas]) expect((await pedir(m, { auth: lector, params: { id: p.proyectoId } })).status).toBe(403);
    expect((await pedir(clientes, { auth: lector })).status).toBe(403);
    expect((await pedir(crearTarea, { auth: lector, params: { id: p.proyectoId }, cuerpo: { titulo: "No" }, clave: "a" })).status).toBe(403);
  });
  it("un proyecto de otra organización responde como inexistente", async () => {
    for (const m of [proyecto, tareas, finanzas]) expect((await pedir(m, { auth: liv.secreto, params: { id: ajeno.proyectoId } })).status).toBe(404);
  });
  it("un colaborador con sesión válida no lee finanzas ni proyectos donde no participa", async () => {
    expect((await pedir(finanzas, { cookie: colaborador, params: { id: p.proyectoId } })).status).toBe(403);
    expect((await pedir(proyecto, { cookie: colaborador, params: { id: p.proyectoId } })).status).toBe(404);
  });
  it("el documento aprobado no se descarga sin permiso comercial", async () => {
    const doc = (await listarDocumentos(admin, { oportunidadId: p.oportunidadId })).filas[0]!;
    const con = async (token?: string) => { vi.resetModules(); vi.doMock("next/headers", () => ({ cookies: async () => ({ get: () => token ? { value: token } : undefined, set() {} }), headers: async () => new Headers() })); return ((await import("@/app/api/documentos/[version]/route")).GET as unknown as Manejador)(new Request("http://localhost:3000/x"), { params: Promise.resolve({ version: doc.version_id }) as Promise<never> }); };
    expect([401, 404]).toContain((await con()).status);
    expect([403, 404]).toContain((await con(colaborador)).status);
    const ok = await con(await sesion(admin));
    expect(ok.status).toBe(200);
    expect(ok.headers.get("content-disposition")).toMatch(/^attachment/);
  });
});

describe("escrituras por HTTP", () => {
  const params = () => ({ id: p.proyectoId });
  it("exige Idempotency-Key y repetir no duplica", async () => {
    expect((await pedir(crearTarea, { auth: liv.secreto, params: params(), cuerpo: { titulo: "Sin clave" } })).status).toBe(400);
    const r = await Promise.all(Array.from({ length: 5 }, () => pedir(crearTarea, { auth: liv.secreto, params: params(), cuerpo: { titulo: "Desde LIV" }, clave: "k1" })));
    expect(r.map((x) => x.status)).toEqual([201, 201, 201, 201, 201]);
    const cuerpos = await Promise.all(r.map((x) => x.json()));
    for (const c of cuerpos) expect(c).toEqual(cuerpos[0]);
    expect(cuerpos[0].id).toBeTruthy();
    const [n] = await bd().select({ n: sql<number>`count(*)::int` }).from(t.tareas).where(sql`titulo = 'Desde LIV' and proyecto_id = ${p.proyectoId}`);
    expect(n!.n).toBe(1);
    expect((await pedir(crearTarea, { auth: liv.secreto, params: params(), cuerpo: { titulo: "Otra" }, clave: "k1" })).status).toBe(409);
    const [a] = await bd().select().from(t.auditoria).where(sql`actor_tipo = 'servicio' and proyecto_id = ${p.proyectoId}`);
    expect(a!.actorNombre).toBe("LIV");
  });
  it("una sesión que aún no activa su segundo factor, o que no lo presentó, no lee ni escribe por la API", async () => {
    const nuevo = await (await nuevaOrg()).persona("administrador"), s = await sesion(nuevo, false), o = { cookie: s, params: params(), cuerpo: { titulo: "Sin factor" }, origen: "http://localhost:3000", clave: randomUUID() };
    expect((await pedir(proyecto, { cookie: s, params: params() })).status).toBe(401);
    expect((await pedir(crearTarea, o)).status).toBe(401);
    await sesion(nuevo);
    expect((await pedir(proyecto, { cookie: s, params: params() })).status).toBe(401);
  });
  it("una escritura con cookie desde otro origen se rechaza", async () => {
    const s = await sesion(admin), o = { cookie: s, params: params(), cuerpo: { titulo: "CSRF" } };
    expect((await pedir(crearTarea, { ...o, clave: "c1", origen: "https://otro.example" })).status).toBe(403);
    expect((await pedir(crearTarea, { ...o, clave: "c2" })).status).toBe(403);
    expect((await pedir(crearTarea, { ...o, clave: "c3", origen: new URL(process.env.URL_GESTION!).origin })).status).toBe(201);
  });
  it("LIV propone un cambio financiero, pero no lo aplica", async () => {
    const antes = (await listarCuotas(admin, { proyectoId: p.proyectoId })).filas[1]!;
    const r = await pedir(proponer, { auth: liv.secreto, clave: "p1", cuerpo: { tipo: "cuota.reprogramar", datos: { cuotaId: antes.id, fechaPrevista: "2027-05-05", motivo: "Atraso" }, justificacion: "Se movió la entrega" } });
    expect(r.status).toBe(201);
    expect((await listarCuotas(admin, { proyectoId: p.proyectoId })).filas.find((c) => c.id === antes.id)!.fecha_prevista).toBe(antes.fecha_prevista);
  });
  it("ninguna credencial puede recibir permisos reservados a personas", async () => {
    await expect(crearCredencial(admin, { nombre: "Total", permisos: ["finanzas.editar"], dias: 30 })).rejects.toThrow();
  });
  it("una credencial revocada deja de servir", async () => {
    await revocarCredencial(admin, liv.id);
    expect((await pedir(proyecto, { auth: liv.secreto, params: params() })).status).toBe(401);
  });
});
