import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { nuevaOrg, proyectoAdjudicado } from "../escenario";
import { cerrarBd } from "@/datos/conexion";
import * as com from "@/modulos/comercial";
import { listarActividad } from "@/modulos/direccion";
import { abrirVersion, listarDocumentos, subirArchivo } from "@/modulos/documentos";
import * as fin from "@/modulos/finanzas";
import type { Actor } from "@/modulos/nucleo";
import * as ops from "@/modulos/operaciones";

/** Protege: qué puede ver y hacer cada rol, organización y participante. */
let e: Awaited<ReturnType<typeof nuevaOrg>>;
let admin: Actor;
beforeAll(async () => { e = await nuevaOrg(); admin = e.admin; });
afterAll(cerrarBd);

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
