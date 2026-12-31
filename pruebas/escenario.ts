import { randomUUID } from "node:crypto";
import { bd } from "@/datos/conexion";
import * as t from "@/datos/esquema";
import { permisosDeRoles, type Rol } from "@/dominio/permisos";
import { adjudicar } from "@/modulos/adjudicacion";
import * as com from "@/modulos/comercial";
import { subirArchivo } from "@/modulos/documentos";
import type { Actor } from "@/modulos/nucleo";
import { guardarPlantilla } from "@/modulos/operaciones";

export async function nuevaOrg() {
  const [o] = await bd().insert(t.organizaciones).values({ nombre: `Prueba ${randomUUID().slice(0, 6)}` }).returning();
  const persona = async (rol: Rol): Promise<Actor> => {
    const [u] = await bd().insert(t.usuarios).values({ correo: `${rol}-${randomUUID()}@prueba.test`, nombre: `Persona ${rol}`, claveHash: "x" }).returning();
    await bd().insert(t.membresias).values({ organizacionId: o!.id, usuarioId: u!.id, roles: [rol] });
    return { tipo: "usuario", id: u!.id, nombre: u!.nombre, organizacionId: o!.id, permisos: permisosDeRoles([rol]) };
  };
  return { org: o!, admin: await persona("administrador"), persona };
}
export const HITOS = [
  { descripcion: "Anticipo", porcentaje: "50", diasPlazo: 0 },
  { descripcion: "Entrega final", porcentaje: "50", diasPlazo: 60 },
];
export async function presupuestoAprobado(a: Actor, o: { neto?: string; moneda?: string; hitos?: object[]; cliente?: string } = {}) {
  const cliente = o.cliente ? { id: o.cliente } : await com.crearCliente(a, { nombre: `Cliente ${randomUUID().slice(0, 6)}` });
  const op = await com.crearOportunidad(a, { clienteId: cliente.id, nombre: "Climatización edificio" });
  const p = await com.crearPresupuesto(a, op.id, { moneda: o.moneda ?? "CLP", neto: o.neto ?? "100000", impuestoPuntos: "19", hitos: o.hitos ?? HITOS });
  await com.enviarPresupuesto(a, p.id);
  const doc = await subirArchivo(a, { titulo: "Presupuesto firmado", ambito: "comercial", categoria: "presupuesto", oportunidadId: op.id }, { nombre: "p.pdf", tipoMime: "application/pdf", datos: Buffer.from("documento") });
  await com.aprobarPresupuesto(a, p.id, { documentoVersionId: doc.versionId });
  return { clienteId: cliente.id, oportunidadId: op.id, presupuestoId: p.id };
}
export async function proyectoAdjudicado(a: Actor, o: Parameters<typeof presupuestoAprobado>[1] & { inicio?: string } = {}) {
  const base = await presupuestoAprobado(a, o);
  const v = await guardarPlantilla(a, { nombre: `Plantilla ${randomUUID()}`, contenido: [{ nombre: "Análisis", tareas: [{ titulo: "Levantamiento", dias: 3, subtareas: ["Visita"] }, { titulo: "Memoria", dias: 2, entregable: true }] }, { nombre: "Detalle", tareas: [{ titulo: "Planos", dias: 5 }] }] });
  const r = await adjudicar(a, base.presupuestoId, { nombre: "Proyecto de prueba", tipo: "proyecto", plantillaVersionId: v.id, inicio: o.inicio ?? "2026-01-10" });
  return { ...base, ...r };
}
