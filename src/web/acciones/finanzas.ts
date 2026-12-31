"use server";
import { ErrorValidacion } from "@/dominio/errores";
import { subirArchivo } from "@/modulos/documentos";
import * as z from "@/modulos/finanzas";
import { informarFallo } from "@/modulos/incidentes";
import { exigir } from "@/modulos/nucleo";
import { archivoDe } from "../archivo";
import { campos, ejecutar, lista, numero, puntosDe, texto } from "../ejecutar";

/** El formulario de «Crear» elige la cuota dentro del propio formulario. */
export const registrarPago = async (f: FormData) => { const cuota = texto(f, "cuotaId"); return cuota ? registrarCobro(cuota, texto(f, "$proyecto") ?? "", f) : ejecutar(async () => { throw new ErrorValidacion({ cuotaId: "Elige la cuota que se pagó." }); }); };
export const crearCuota = async (f: FormData) => ejecutar(async (a) => { const q = await z.crearCuota(a, { ...campos(f), neto: numero(f, "neto"), impuestoPuntos: numero(f, "impuestoPuntos") }); return { mensaje: `Cuota ${q.numero} agregada. Queda por cobrar.` }; });
export const pagarParteDe = async (f: FormData) => { const id = texto(f, "$parte"); return id ? pagarParte(id, f) : ejecutar(async () => { throw new ErrorValidacion({ $parte: "Elige a quién se pagó." }); }); };
export const registrarCobro = async (cuotaId: string, proyectoId: string, f: FormData) => ejecutar(async (a) => {
  exigir(a, "finanzas.editar");
  const uf = f.has("uf.valor") ? { valor: numero(f, "uf.valor"), fecha: texto(f, "uf.fecha"), fuente: texto(f, "uf.fuente") } : null;
  const datos = { ...campos(f), uf, aplicaciones: [{ cuotaId, monto: numero(f, "monto") }] };
  const c = await z.registrarCobro(a, datos);
  // El respaldo se sube después: un fallo del almacenamiento no debe perder el registro del cobro.
  const archivo = await archivoDe(f);
  if (archivo) {
    try { const doc = await subirArchivo(a, { titulo: `Respaldo ${c.referencia}`, categoria: "respaldo", ambito: "finanzas", proyectoId }, archivo); await z.vincularRespaldo(a, c.id, doc.documentoId); }
    catch (e) { await informarFallo(e, { operacion: "documentos.subirArchivo" }); return "Cobro registrado, pero el respaldo no se pudo guardar. Adjúntalo desde Cobros."; }
  }
  return "Cobro registrado.";
});
export const adjuntarRespaldo = async (cobroId: string, proyectoId: string, f: FormData) => ejecutar(async (a) => { const x = await archivoDe(f); const doc = await subirArchivo(a, { titulo: `Respaldo ${texto(f, "ref") ?? ""}`.trim(), categoria: "respaldo", ambito: "finanzas", proyectoId }, x ?? { nombre: "", tipoMime: "", datos: Buffer.alloc(0) }); await z.vincularRespaldo(a, cobroId, doc.documentoId); return "Respaldo adjuntado."; });
export const anularCobro = async (id: string, f: FormData) => ejecutar(async (a) => { await z.anularCobro(a, id, campos(f)); return "Cobro anulado. El saldo de la cuota volvió a su valor anterior."; });
export const reprogramarCuota = async (id: string, f: FormData) => ejecutar(async (a) => { await z.reprogramarCuota(a, id, campos(f)); return "Cuota reprogramada."; });
export const crearParticipante = async (f: FormData) => ejecutar(async (a) => { await z.crearParticipante(a, campos(f)); return "Participante agregado."; });
export const crearAcuerdo = async (proyectoId: string, f: FormData) => ejecutar(async (a) => { await z.crearAcuerdo(a, proyectoId, { ...campos(f), partes: lista(f, "partes").map((p) => ({ participanteId: p.participanteId, porcentaje: puntosDe(p.porcentaje, "partes") })) }); return "Acuerdo de reparto guardado."; });
export const distribuir = async (aplicacionId: string) => ejecutar(async (a) => { const r = await z.distribuirCobro(a, aplicacionId); return r.yaExistia ? "Este cobro ya estaba distribuido." : "Cobro distribuido entre los participantes."; });
export const pagarParte = async (id: string, f: FormData) => ejecutar(async (a) => { await z.pagarParticipante(a, id, { ...campos(f), monto: numero(f, "monto") }); return "Pago al participante registrado."; });
export const crearGasto = async (f: FormData) => ejecutar(async (a) => { await z.crearGasto(a, { ...campos(f), monto: numero(f, "monto") }); return "Gasto registrado."; });
export const moverGasto = async (id: string, estado: string) => ejecutar((a) => z.cambiarEstadoGasto(a, id, { estado }));
export const pagarGasto = async (id: string, f: FormData) => ejecutar(async (a) => { await z.cambiarEstadoGasto(a, id, { ...campos(f), estado: "pagado" }); return "Pago registrado en caja."; });
