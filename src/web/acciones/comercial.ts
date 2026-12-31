"use server";
import { ErrorValidacion } from "@/dominio/errores";
import { adjudicar } from "@/modulos/adjudicacion";
import * as c from "@/modulos/comercial";
import { subirArchivo } from "@/modulos/documentos";
import { exigir } from "@/modulos/nucleo";
import { campos, ejecutar, lista, marcado, numero, puntosDe, texto } from "../ejecutar";
import { archivoDe } from "../archivo";

export const crearCliente = async (f: FormData) => ejecutar(async (a) => { const x = await c.crearCliente(a, campos(f)); return { mensaje: "Cliente creado.", ir: `/comercial/clientes?elemento=${x.id}` }; });
export const editarCliente = async (id: string, f: FormData) => ejecutar(async (a) => { await c.actualizarCliente(a, id, campos(f)); return "Cliente actualizado."; });
export const crearContacto = async (clienteId: string, f: FormData) => ejecutar(async (a) => { await c.crearContacto(a, { ...campos(f), clienteId }); return "Contacto agregado."; });
export const crearOportunidad = async (f: FormData) => ejecutar(async (a) => { const x = await c.crearOportunidad(a, { ...campos(f), esLicitacion: marcado(f, "esLicitacion") }); return { mensaje: "Oportunidad creada.", ir: marcado(f, "$rio") ? `/comercial?oportunidad=${x.id}` : `/comercial/oportunidades?elemento=${x.id}` }; });
export const editarOportunidad = async (id: string, f: FormData) => ejecutar(async (a) => { await c.actualizarOportunidad(a, id, { ...campos(f), esLicitacion: marcado(f, "esLicitacion") }); return "Oportunidad actualizada."; });
export const moverOportunidad = async (id: string, estado: string) => ejecutar((a) => c.cambiarEstadoOportunidad(a, id, { estado }));
export const perderOportunidad = async (id: string, f: FormData) => ejecutar(async (a) => { await c.cambiarEstadoOportunidad(a, id, { estado: "perdida", motivoPerdida: texto(f, "motivoPerdida") }); return "Oportunidad cerrada como perdida."; });
export const seguir = async (oportunidadId: string, f: FormData) => ejecutar(async (a) => { await c.registrarSeguimiento(a, { ...campos(f), oportunidadId }); return "Seguimiento registrado."; });

const presupuesto = (f: FormData) => ({
  ...campos(f), neto: numero(f, "neto"), impuestoPuntos: numero(f, "impuestoPuntos"),
  hitos: lista(f, "hitos").map((h) => ({ descripcion: h.descripcion, porcentaje: puntosDe(h.porcentaje, "hitos"), diasPlazo: h.diasPlazo === "" ? null : h.diasPlazo })),
});
/** Los formularios de «Crear» eligen el registro dentro del propio formulario. */
const elegida = (f: FormData, campo: string, que: string) => { const x = texto(f, campo); if (!x) throw new ErrorValidacion({ [campo]: `Elige ${que}.` }); return x; };
export const crearPresupuestoDe = async (f: FormData) => ejecutar(async (a) => { const id = elegida(f, "oportunidadId", "una oportunidad"), p = await c.crearPresupuesto(a, id, presupuesto(f)); return { mensaje: `Presupuesto v${p.version} guardado como borrador.`, ir: `/comercial/oportunidades?elemento=${id}` }; });
export const seguirOportunidad = async (f: FormData) => ejecutar(async (a) => { await c.registrarSeguimiento(a, { ...campos(f), oportunidadId: elegida(f, "oportunidadId", "una oportunidad") }); return "Seguimiento registrado."; });
export const crearPresupuesto = async (oportunidadId: string, f: FormData) => ejecutar(async (a) => { const p = await c.crearPresupuesto(a, oportunidadId, presupuesto(f)); return { mensaje: `Presupuesto v${p.version} guardado como borrador.` }; });
export const editarPresupuesto = async (id: string, f: FormData) => ejecutar(async (a) => { await c.actualizarPresupuesto(a, id, presupuesto(f)); return "Borrador actualizado."; });
export const enviarPresupuesto = async (id: string) => ejecutar(async (a) => { await c.enviarPresupuesto(a, id); return "Presupuesto marcado como enviado."; });
export const rechazarPresupuesto = async (id: string, f: FormData) => ejecutar(async (a) => { await c.rechazarPresupuesto(a, id, campos(f)); return "Rechazo registrado."; });
export const aprobarPresupuesto = async (id: string, oportunidadId: string, f: FormData) => ejecutar(async (a) => {
  exigir(a, "comercial.aprobar");
  let documentoVersionId = texto(f, "documentoVersionId");
  if (!documentoVersionId) {
    const archivo = await archivoDe(f);
    if (!archivo) throw new ErrorValidacion({ archivo: "Adjunta el documento aceptado por el cliente." });
    const p = await c.obtenerPresupuesto(a, id);
    documentoVersionId = (await subirArchivo(a, { titulo: `Presupuesto v${p.version} aprobado`, ambito: "comercial", categoria: "presupuesto", oportunidadId }, archivo)).versionId;
  }
  await c.aprobarPresupuesto(a, id, { documentoVersionId, aceptarVencido: marcado(f, "aceptarVencido") });
  return "Presupuesto aprobado. Ya puedes adjudicar.";
});
export const adjudicarPresupuesto = async (id: string, f: FormData) => ejecutar(async (a) => { const r = await adjudicar(a, id, campos(f)); return { mensaje: r.yaExistia ? `Ya estaba adjudicado como ${r.codigo}. No se creó nada nuevo.` : `Proyecto ${r.codigo} creado con sus cuotas previstas.`, ir: marcado(f, "$obra") ? `/operaciones?proyecto=${r.proyectoId}${r.yaExistia ? "" : "&nace=1"}` : `/proyectos/${r.proyectoId}` }; });
