import { readFileSync, readdirSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { capas, formularios, CONTROLES, migraciones, revisarTodo } from "../../scripts/auditoria/revisar";
import { ESQUEMAS, RUTAS, especificacion } from "@/contratos/api";
import { cerrarBd } from "@/datos/conexion";
import { hoy } from "@/dominio/fechas";
import { crearAcuerdo, crearGasto, crearParticipante, distribuirCobro, listarCobros, listarCuotas, registrarCobro } from "@/modulos/finanzas";
import { crearCredencial } from "@/modulos/identidad";
import { planDe } from "@/modulos/operaciones";
import { nuevaOrg, proyectoAdjudicado } from "../escenario";

/** Protege: que la API publicada responda exactamente lo que dice su especificación, y que los controles de código detecten desvíos. */
vi.mock("server-only", () => ({}));
afterAll(cerrarBd);
type Modulo = Record<string, (r: Request, c: { params: Promise<object> }) => Promise<Response>>;
const RAIZ = "src/app/api/v1";
const manejador = async (ruta: string, metodo: string) => ((await import(/* @vite-ignore */ `../../${RAIZ}${ruta.replaceAll("{id}", "[id]")}/route.ts`)) as Modulo)[metodo.toUpperCase()]!;
let auth: string, ids: Record<string, string>;
const pedir = async (metodo: string, ruta: string, o: { cuerpo?: unknown; clave?: string; id?: string; auth?: string } = {}) => (await manejador(ruta, metodo))(new Request(`http://localhost:3000/api/v1${ruta}`, { method: metodo.toUpperCase(), headers: { authorization: `Bearer ${o.auth ?? auth}`, ...(o.clave && { "idempotency-key": o.clave }) }, ...(o.cuerpo !== undefined && { body: JSON.stringify(o.cuerpo) }) }), { params: Promise.resolve({ id: o.id }) });
beforeAll(async () => {
  const { admin } = await nuevaOrg(), p = await proyectoAdjudicado(admin), q = (await listarCuotas(admin, { proyectoId: p.proyectoId })).filas[0]!;
  // Finanzas con datos en todas sus secciones, para que ningún campo quede sin comprobar.
  const [a, b] = [await crearParticipante(admin, { nombre: "A", tipo: "persona" }), await crearParticipante(admin, { nombre: "B", tipo: "empresa" })];
  await crearAcuerdo(admin, p.proyectoId, { vigenteDesde: "2020-01-01", partes: [{ participanteId: a.id, porcentaje: "50" }, { participanteId: b.id, porcentaje: "50" }] });
  await registrarCobro(admin, { fecha: hoy(), moneda: "CLP", origen: "T", referencia: "API-1", aplicaciones: [{ cuotaId: q.id, monto: "1000" }] });
  await distribuirCobro(admin, (await listarCobros(admin, { proyectoId: p.proyectoId })).filas[0]!.aplicacion_id);
  await crearGasto(admin, { tipo: "fijo", concepto: "x", moneda: "CLP", monto: "10", fecha: hoy(), proyectoId: p.proyectoId });
  auth = (await crearCredencial(admin, { nombre: "API", permisos: ["comercial.leer", "finanzas.leer", "proyectos.leer", "proyectos.leer_todos", "tareas.editar", "propuestas.crear"], dias: 2 })).secreto;
  const c = await pedir("post", "/proyectos/{id}/tareas", { id: p.proyectoId, clave: "base", cuerpo: { titulo: "Base" } });
  ids = { proyectos: p.proyectoId, tareas: ((await c.json()) as { id: string }).id };
  expect((await planDe(admin, p.proyectoId)).tareas.length).toBeGreaterThan(0);
});

describe("API publicada", () => {
  it("toda ruta de v1 está en la especificación y viceversa", () => {
    const reales = readdirSync(RAIZ, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith("route.ts") && !f.startsWith("openapi")).flatMap((f) => [...readFileSync(`${RAIZ}/${f}`, "utf8").matchAll(/export const (GET|POST|PATCH|PUT|DELETE)/g)].map((m) => `${m[1]!.toLowerCase()} /${f.replace("/route.ts", "").replaceAll("[id]", "{id}")}`));
    expect(reales.sort()).toEqual(RUTAS.map((r) => `${r.metodo} ${r.ruta}`).sort());
    expect(JSON.parse(readFileSync("docs/openapi.json", "utf8"))).toEqual(JSON.parse(JSON.stringify(especificacion())));
  });
  it("cada respuesta correcta cumple su esquema, sin campos de más", async () => {
    let propuesta = "";
    for (const r of RUTAS) {
      const cuerpo = r.entrada && { TareaNueva: { titulo: "Nueva" }, EstadoTarea: { estado: "en_curso" }, PropuestaNueva: { tipo: "tarea.estado", datos: { tareaId: ids.tareas, estado: "completada" }, justificacion: "x" } }[r.entrada as "TareaNueva"];
      if (cuerpo) ESQUEMAS[r.entrada!].parse(cuerpo);
      const x = await pedir(r.metodo, r.ruta, { cuerpo, clave: cuerpo && `c-${r.ruta}`, id: r.ruta.startsWith("/propuestas/") ? propuesta : ids[r.ruta.split("/")[1]!] });
      const j = await x.json() as { id: string; datos?: unknown[] }, v = ESQUEMAS[r.salida].safeParse(j);
      expect(x.status, `${r.metodo} ${r.ruta}`).toBe(r.exito ?? 200); expect(v.error?.issues, `${r.metodo} ${r.ruta}`).toBeUndefined();
      expect(x.headers.get("x-correlacion")).toMatch(/^[\w-]{8,64}$/); if (r.lista) expect(j.datos!.length).toBeGreaterThan(0);
      if (r.ruta === "/propuestas") propuesta = j.id;
    }
  });
  it("los errores usan un solo formato, con código del catálogo y correlación", async () => {
    const casos = [[401, pedir("get", "/yo", { auth: "soren_x_y" })], [404, pedir("get", "/proyectos/{id}", { id: crypto.randomUUID() })], [404, pedir("get", "/proyectos/{id}", { id: "no-es-un-id" })], [400, pedir("post", "/proyectos/{id}/tareas", { id: ids.proyectos, cuerpo: {}, clave: "z" })], [400, pedir("post", "/propuestas", { cuerpo: { tipo: "cobro.registrar", datos: {}, justificacion: "x" }, clave: "y" })]] as const;
    for (const [estado, p] of casos) { const x = await p, j = await x.json(); expect(x.status).toBe(estado); expect(ESQUEMAS.Error.safeParse(j).error?.issues).toBeUndefined(); }
  });
});

describe("controles de código", () => {
  it("el código actual no tiene hallazgos", () => { expect(revisarTodo()).toEqual([]); });
  it("detectan una capa saltada, un formulario que expone lo escrito y una migración alterada", async () => {
    const fs = await import("node:fs"), ruta = "src/ui/zz-prueba-temporal.tsx";
    fs.writeFileSync(ruta, `import { bd } from "@/datos/conexion";\nexport const x = <form onSubmit={() => bd}><input name="clave" /></form>;\n`);
    try {
      expect(capas([ruta])).toMatchObject([{ control: "capas", donde: `${ruta}:1` }]);
      expect(formularios([ruta])).toMatchObject([{ control: "formularios", donde: `${ruta}:2` }]);
    } finally { fs.rmSync(ruta); }
    expect(migraciones(undefined, { ...JSON.parse(fs.readFileSync("src/datos/migraciones/huellas.json", "utf8")), "0003_trazabilidad.sql": "otra" }).some((h) => h.evidencia === "Cambió después de registrarse")).toBe(true);
    expect(Object.keys(CONTROLES)).toHaveLength(9);
  });
});
