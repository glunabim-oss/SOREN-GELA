"use server";
import { resolverPropuesta } from "@/modulos/direccion";
import * as i from "@/modulos/identidad";
import { definirExigencia, restablecer } from "@/modulos/segundofactor";
import { conciliar, importar } from "@/modulos/migracion";
import { resolverTrabajo, solicitarAlertas } from "@/modulos/trabajos";
import { ErrorValidacion } from "@/dominio/errores";
import { archivoDe } from "../archivo";
import { campos, ejecutar, marcado, texto, varios } from "../ejecutar";

export const resolver = async (id: string, aprobar: boolean, f: FormData) => ejecutar(async (a) => { await resolverPropuesta(a, id, { aprobar, resolucion: texto(f, "resolucion") }); return aprobar ? "Propuesta aprobada y aplicada." : "Propuesta rechazada."; });
export const reintentarTrabajo = async (id: string) => ejecutar(async (a) => { await resolverTrabajo(a, id, "reintentar"); return "El trabajo volvió a la cola."; });
export const descartarTrabajo = async (id: string) => ejecutar(async (a) => { await resolverTrabajo(a, id, "descartar"); return "Trabajo descartado."; });
export const evaluarAhora = async () => ejecutar(async (a) => { await solicitarAlertas(a); return "Evaluación en cola. Se ejecutará en unos segundos."; });

export const crearUsuario = async (f: FormData) => ejecutar(async (a) => { const u = await i.crearUsuario(a, { ...campos(f), roles: varios(f, "roles") }); return { revelar: { titulo: "Clave inicial", valor: u.claveInicial, nota: "Entrégala en persona o por un canal seguro. Se pedirá cambiarla al primer ingreso y no se volverá a mostrar." } }; });
export const editarUsuario = async (usuarioId: string, f: FormData) => ejecutar(async (a) => { await i.actualizarMembresia(a, { usuarioId, roles: varios(f, "roles"), activa: marcado(f, "activa") }); return "Cuenta actualizada."; });
export const restablecerFactor = async (usuarioId: string) => ejecutar(async (a) => { await restablecer(a, usuarioId); return "Segundo factor restablecido. Se cerraron sus sesiones."; });
export const exigirFactor = async (exige: boolean) => ejecutar(async (a) => { await definirExigencia(a, exige); return exige ? "Desde ahora se exige a todas las personas." : "Ya no se exige. Quien lo tenga activo lo seguirá usando."; });
export const crearCredencial = async (f: FormData) => ejecutar(async (a) => { const c = await i.crearCredencial(a, { ...campos(f), permisos: varios(f, "permisos") }); return { revelar: { titulo: "Credencial de servicio", valor: c.secreto, nota: "Guárdala como secreto en el servicio que la usará. No se volverá a mostrar." } }; });
export const revocarCredencial = async (id: string) => ejecutar(async (a) => { await i.revocarCredencial(a, id); return "Credencial revocada."; });

export const cargarImportacion = async (f: FormData) => ejecutar(async (a) => { const x = await archivoDe(f); if (!x) throw new ErrorValidacion({ archivo: "Elige un archivo CSV." }); const r = await importar(a, x.nombre, x.datos.toString("utf8")); return `${r.registros} registros en revisión y ${r.excluidas} filas excluidas.`; });
export const conciliarRegistro = async (id: string, accion: "crear" | "vincular" | "descartar", f: FormData) => ejecutar(async (a) => { await conciliar(a, id, { ...campos(f), accion }); return accion === "descartar" ? "Registro descartado." : "Registro conciliado."; });
