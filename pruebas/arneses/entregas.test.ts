import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { especificacion } from "@/contratos/api";
import { bd, cerrarBd, crearConexion } from "@/datos/conexion";
import * as sop from "@/modulos/soporte";
import type { Actor } from "@/modulos/nucleo";
import { instalacion } from "@/observabilidad/version";
import { type Cambio, decidir, manifiesto, publicable, revisarCambio } from "../../scripts/entrega";
import { nuevaOrg } from "../escenario";
import { PREFIJO_ROLES } from "../comun";

/** Protege: un número de versión, un contenido. Y que lo mostrado del despliegue sea lo que informó el servidor. */
const paquete = JSON.parse(readFileSync("package.json", "utf8")) as { version: string };
const nota = (version: string, tipo: "parche" | "menor" | "mayor" = "parche", ventana?: string) => ({ version, tipo, novedades: ["Algo"], ...(ventana && { ventana }) });
const cambio = (x: Partial<Cambio> = {}): Cambio => ({ rutas: ["src/a.ts"], version: "1.2.4", anterior: "1.2.3", bloqueo: "1.2.4", novedades: [nota("1.2.4"), nota("1.2.3")], novedadesAnteriores: [nota("1.2.3")], incompatibles: [], ...x });

describe("versión única", () => {
  it("interfaz, API y archivo de bloqueo dicen lo mismo que package.json", () => {
    expect(instalacion.version).toBe(paquete.version);
    expect(especificacion().info.version).toBe(paquete.version);
    expect((JSON.parse(readFileSync("package-lock.json", "utf8")) as { version: string }).version).toBe(paquete.version);
    expect((JSON.parse(readFileSync("src/novedades.json", "utf8")) as { version: string }[])[0]!.version).toBe(paquete.version);
  });
});
describe("declaración de cada cambio", () => {
  it("acepta el siguiente número según el tipo y la primera entrega", async () => {
    expect(await revisarCambio(cambio())).toEqual([]);
    expect(await revisarCambio(cambio({ version: "2.0.0", bloqueo: "2.0.0", novedades: [nota("2.0.0", "mayor"), nota("1.2.3")] }))).toEqual([]);
    expect(await revisarCambio(cambio({ anterior: null, novedades: [nota("1.2.4")], novedadesAnteriores: [] }))).toEqual([]);
  });
  it("rechaza un cambio publicable sin versión, un salto y un historial reescrito", async () => {
    expect((await revisarCambio(cambio({ version: "1.2.3", bloqueo: "1.2.3", novedades: [nota("1.2.3")] }))).join()).toMatch(/conserva la versión/);
    expect((await revisarCambio(cambio({ version: "1.3.0", bloqueo: "1.3.0", novedades: [nota("1.3.0"), nota("1.2.3")] }))).join()).toMatch(/da 1\.2\.4/);
    expect((await revisarCambio(cambio({ novedades: [nota("1.2.4"), { ...nota("1.2.3"), novedades: ["Otra cosa"] }] }))).join()).toMatch(/ya entregada/);
    expect((await revisarCambio(cambio({ bloqueo: "1.2.3" }))).join()).toMatch(/package-lock/);
  });
  it("un cambio documental no sube la versión", async () => {
    const docs = { rutas: ["docs/a.md", "README.md", "pruebas/x.test.ts", ".github/workflows/pruebas.yml"], novedades: [nota("1.2.3")] };
    expect(await revisarCambio(cambio({ ...docs, version: "1.2.3", bloqueo: "1.2.3" }))).toEqual([]);
    expect((await revisarCambio(cambio(docs))).join()).toMatch(/no debe subir/);
    expect(["src/novedades.json", "despliegue/compose.yml", "Dockerfile", "package.json", "scripts/empaquetar.mjs"].every(publicable)).toBe(true);
  });
  it("una migración que impide volver exige declarar la ventana", async () => {
    expect((await revisarCambio(cambio({ incompatibles: ["0009.sql"] }))).join()).toMatch(/--ventana/);
    expect(await revisarCambio(cambio({ incompatibles: ["0009.sql"], novedades: [nota("1.2.4", "parche", "Cambia la estructura"), nota("1.2.3")] }))).toEqual([]);
  });
});
describe("publicación", () => {
  it("no publica dos contenidos con el mismo número y retoma la misma entrega", () => {
    expect(decidir({ version: "1.0.0", revision: "a", etiquetada: null, rutas: [] }).publicar).toBe(true);
    expect(decidir({ version: "1.0.0", revision: "a", etiquetada: "a", rutas: [] }).publicar).toBe(true);
    expect(decidir({ version: "1.0.0", revision: "b", etiquetada: "a", rutas: ["docs/x.md"] }).publicar).toBe(false);
    expect(() => decidir({ version: "1.0.0", revision: "b", etiquetada: "a", rutas: ["src/x.ts"] })).toThrow(/ya se publicó/);
  });
  it("el manifiesto distingue versión, commit, digest y esquema, y se niega si falta alguno", () => {
    const bueno = { revision: "a".repeat(40), imagen: "registro/soren", digest: `sha256:${"b".repeat(64)}`, construida: "2026-01-01T00:00:00Z" };
    const m = manifiesto(bueno), diario = JSON.parse(readFileSync("src/datos/migraciones/meta/_journal.json", "utf8")) as { entries: { tag: string }[] };
    expect(m).toMatchObject({ formato: 1, version: paquete.version, ...bueno, esquema: { migraciones: diario.entries.length, ultima: diario.entries.at(-1)!.tag, incompatibles: [] } });
    expect(() => manifiesto({ ...bueno, digest: "" })).toThrow();
    expect(() => manifiesto({ ...bueno, revision: "abc" })).toThrow();
  });
});

describe("registro de despliegues", () => {
  let admin: Actor; const id = randomUUID();
  const respaldo = crearConexion(Object.assign(new URL(process.env.DATABASE_URL!), { username: `${PREFIJO_ROLES}_respaldo`, password: "prueba" }).href, 1);
  const paso = (estado: string, extra = "") => respaldo.pool.query("insert into despliegue_eventos (despliegue, estado, version, revision, version_anterior, origen, esquema, respaldo, detalle) values ($1, $2, '9.9.9', 'abc', '9.9.8', 'manual', 6, nullif($3, ''), 'x')", [id, estado, extra]);
  beforeAll(async () => { admin = (await nuevaOrg()).admin; });
  afterAll(async () => { await respaldo.pool.end(); await cerrarBd(); });
  it("solo admite agregar estados conocidos", async () => {
    await paso("preparando"); await paso("migrando", "soren-1.dump"); await paso("verificando");
    await expect(paso("lista")).rejects.toThrow(/despliegue_eventos_estado/);
    await expect(bd().execute(sql`update despliegue_eventos set estado = 'instalada'`)).rejects.toThrow();
    await expect(respaldo.pool.query("delete from despliegue_eventos")).rejects.toThrow(/permission denied/);
  });
  it("el panel muestra un despliegue con sus pasos, el esquema coincide y un fallo abre alerta hasta la siguiente instalación", async () => {
    await paso("fallida");
    const p = await sop.panelSoporte(admin);
    expect(p.despliegues).toHaveLength(1);
    expect(p.despliegues[0]).toMatchObject({ version: "9.9.9", anterior: "9.9.8", estado: "fallida", respaldo: "soren-1.dump" });
    expect(p.despliegues[0]!.pasos.map((x) => x.estado)).toEqual(["preparando", "migrando", "verificando", "fallida"]);
    expect(p.estado.esquema.base).toBe(p.estado.esquema.codigo);
    const claves = async () => sop.condiciones(await sop.estadoTecnico(), {}).map((c) => c.clave);
    expect(await claves()).toContain("despliegue_fallido");
    await paso("instalada"); expect(await claves()).not.toContain("despliegue_fallido");
    const e = await sop.estadoTecnico();
    expect(sop.condiciones({ ...e, esquema: { ...e.esquema, base: e.esquema.codigo - 1 }, despliegue: { estado: "migrando", version: "9.9.9", minutos: 31 } }, {}).map((c) => c.clave)).toEqual(expect.arrayContaining(["esquema_atrasado", "despliegue_fallido"]));
  });
});
