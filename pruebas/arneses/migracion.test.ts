import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { nuevaOrg } from "../escenario";
import { cerrarBd } from "@/datos/conexion";
import * as com from "@/modulos/comercial";
import { conciliar, importar, informeConciliacion } from "@/modulos/migracion";
import type { Actor } from "@/modulos/nucleo";
import * as ops from "@/modulos/operaciones";

/** Protege: la correspondencia con Monday y la conciliación manual. Usa archivos sintéticos y nunca se conecta a Monday. */
let e: Awaited<ReturnType<typeof nuevaOrg>>;
let admin: Actor;
beforeAll(async () => { e = await nuevaOrg(); admin = e.admin; });
afterAll(cerrarBd);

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
