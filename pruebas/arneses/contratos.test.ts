import { readdirSync, readFileSync } from "node:fs";
import { afterAll, describe, expect, it } from "vitest";
import { CONTRATOS, MODULOS, type NombreOperacion } from "@/contratos";
import { operacion } from "@/contratos/operacion";
import { cerrarBd } from "@/datos/conexion";
import { CATALOGO, ErrorConflicto, ErrorNegocio } from "@/dominio/errores";
import { PERMISOS } from "@/dominio/permisos";
import { auditar, exigir } from "@/modulos/nucleo";
import { adjudicar } from "@/modulos/adjudicacion";
import { nuevaOrg, presupuestoAprobado } from "../escenario";

/** Protege: que los contratos publicados describan el código real. */
afterAll(cerrarBd);
const fuentes = Object.fromEntries(readdirSync("src/modulos").map((f) => [f.replace(".ts", ""), readFileSync(`src/modulos/${f}`, "utf8")]));

describe("correspondencia con el código", () => {
  it("todo módulo tiene ficha y toda operación declarada existe envuelta por su contrato", () => {
    expect(Object.keys(MODULOS).sort()).toEqual(Object.keys(fuentes).sort());
    const envueltas = Object.values(fuentes).flatMap((s) => [...s.matchAll(/= operacion\("([\w.]+)"/g)].map((m) => m[1]!));
    expect(envueltas.sort()).toEqual(Object.keys(CONTRATOS).sort());
  });
  it("los permisos declarados son los que exige la operación", () => {
    for (const [nombre, c] of Object.entries(CONTRATOS)) {
      const s = fuentes[nombre.split(".")[0]!]!, i = s.indexOf(`operacion("${nombre}"`), cuerpo = s.slice(i, s.indexOf("\n});\n", i));
      const exigidos = [...cuerpo.matchAll(/exigir\(a, ([^)]*)\)/g)].flatMap((m) => [...m[1]!.matchAll(/"([\w.]+)"/g)].map((x) => x[1]!));
      // Un permiso que depende del caso se explica en `acceso`.
      for (const p of exigidos) if (!c.acceso) expect(c.permisos, `${nombre} exige ${p}`).toContain(p);
      if (!c.permisos.length) expect(c.acceso, `${nombre} sin permiso ni condición de acceso`).toBeTruthy();
      for (const p of c.permisos) expect(PERMISOS).toHaveProperty([p]);
    }
  });
  it("ningún código de error queda fuera del catálogo ni sin uso", () => {
    const todo = [...Object.values(fuentes), ...["dominio/dinero.ts", "dominio/estados.ts", "dominio/errores.ts", "web/api.ts", "observabilidad/clasificar.ts", "integraciones/almacen.ts"].map((f) => readFileSync(`src/${f}`, "utf8"))].join("\n");
    for (const c of Object.keys(CATALOGO)) expect(todo.split(`"${c}"`).length, `"${c}" no se usa`).toBeGreaterThan(1);
  });
});

describe("la verificación detecta desvíos", () => {
  it("una operación que devuelve un error no declarado hace fallar el arnés", async () => {
    const mala = operacion("trabajos.solicitarAlertas" as NombreOperacion, async () => { throw new ErrorConflicto("x"); });
    await expect(mala()).rejects.toThrow(/Contrato: trabajos.solicitarAlertas respondió "conflicto"/);
  });
  it("y una que registra una acción no declarada también", async () => {
    const { admin } = await nuevaOrg();
    const mala = operacion("documentos.abrirVersion" as NombreOperacion, async (a: typeof admin) => { exigir(a, "proyectos.leer"); await auditar(a, { accion: "cobro.registrar", entidad: "cobro", resumen: "x" }); });
    await expect(mala(admin)).rejects.toThrow(/registró "cobro.registrar"/);
  });
});

describe("adjudicar: cuándo crea, cuándo devuelve y cuándo rechaza", () => {
  it("cumple los tres casos de su contrato", async () => {
    const { admin, persona } = await nuevaOrg(), datos = { nombre: "Proyecto", tipo: "proyecto" };
    const { presupuestoId } = await presupuestoAprobado(admin);
    const creado = await adjudicar(admin, presupuestoId, datos);
    expect(creado.yaExistia).toBe(false);
    expect(await adjudicar(admin, presupuestoId, { ...datos, nombre: "Otro", codigo: "ID-7777" })).toEqual({ ...creado, yaExistia: true });
    const otro = await presupuestoAprobado(admin), codigo = async (p: Promise<unknown>) => p.then(() => "ninguno", (e: ErrorNegocio) => e.codigo);
    expect(await codigo(adjudicar(await persona("comercial"), otro.presupuestoId, datos))).toBe("sin_permiso");
    expect(await codigo(adjudicar(admin, otro.presupuestoId, { ...datos, codigo: creado.codigo }))).toBe("conflicto");
    expect(await codigo(adjudicar(admin, otro.presupuestoId, { ...datos, responsableId: crypto.randomUUID() }))).toBe("validacion");
    expect(await codigo(adjudicar((await nuevaOrg()).admin, otro.presupuestoId, datos))).toBe("no_encontrado");
  });
});
