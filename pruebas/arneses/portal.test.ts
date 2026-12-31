import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { nuevaOrg, proyectoAdjudicado } from "../escenario";
import { bd, cerrarBd } from "@/datos/conexion";
import * as t from "@/datos/esquema";
import { subirArchivo } from "@/modulos/documentos";
import type { Actor } from "@/modulos/nucleo";
import * as portal from "@/modulos/portal";

/** Protege: que un cliente vea solo lo publicado para él. */
let e: Awaited<ReturnType<typeof nuevaOrg>>;
let admin: Actor;
beforeAll(async () => { e = await nuevaOrg(); admin = e.admin; });
afterAll(cerrarBd);
const contar = async (tabla: string, donde: ReturnType<typeof sql>) => Number((await bd().execute(sql`select count(*) as n from ${sql.raw(tabla)} where ${donde}`)).rows[0]!.n);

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
