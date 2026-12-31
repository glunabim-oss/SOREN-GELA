"use server";
import { ErrorValidacion } from "@/dominio/errores";
import * as adj from "@/modulos/adjudicacion";
import * as d from "@/modulos/documentos";
import * as o from "@/modulos/operaciones";
import * as p from "@/modulos/portal";
import { archivoDe } from "../archivo";
import { campos, ejecutar, texto, varios } from "../ejecutar";

export const crearProyecto = async (f: FormData) => ejecutar(async (a) => { const r = await adj.crearProyecto(a, campos(f)); return { mensaje: `Proyecto ${r.codigo} ingresado.`, ir: `/operaciones?proyecto=${r.proyectoId}&nace=1` }; });
/** Los formularios de «Crear» eligen el proyecto dentro del propio formulario. */
const proyectoDe = (f: FormData) => { const x = texto(f, "proyectoId"); if (!x) throw new ErrorValidacion({ proyectoId: "Elige un proyecto." }); return x; };
export const crearTareaDe = async (f: FormData) => ejecutar(async (a) => { await o.crearTarea(a, { ...campos(f), proyectoId: proyectoDe(f), requiere: varios(f, "requiere") }); return "Tarea creada en el plan del proyecto."; });
export const crearEntregableDe = async (f: FormData) => ejecutar(async (a) => { await o.crearEntregable(a, proyectoDe(f), campos(f)); return "Entregable agregado al proyecto."; });
export const editarProyecto = async (id: string, f: FormData) => ejecutar(async (a) => { await o.actualizarProyecto(a, id, campos(f)); return "Proyecto actualizado."; });
export const cambiarEstadoProyecto = async (id: string, f: FormData) => ejecutar(async (a) => { await o.cambiarEstadoProyecto(a, id, campos(f)); return "Estado general actualizado."; });
export const aplicarPlantilla = async (id: string, f: FormData) => ejecutar(async (a) => { await adj.planificarProyecto(a, id, campos(f)); return "Plan creado desde la plantilla."; });
export const cambiarFase = async (id: string, faseId: string) => ejecutar((a) => o.cambiarFase(a, id, faseId));
export const agregarMiembro = async (id: string, f: FormData) => ejecutar(async (a) => { await o.modificarEquipo(a, id, campos(f)); return "Equipo actualizado."; });
export const quitarMiembro = async (id: string, usuarioId: string) => ejecutar(async (a) => { await o.modificarEquipo(a, id, { usuarioId, quitar: true }); return "Persona quitada del equipo."; });
export const crearTarea = async (proyectoId: string | null, f: FormData) => ejecutar(async (a) => { await o.crearTarea(a, { ...campos(f), proyectoId, requiere: varios(f, "requiere") }); return "Tarea creada."; });
export const editarTarea = async (id: string, f: FormData) => ejecutar(async (a) => { await o.actualizarTarea(a, id, { ...campos(f), requiere: varios(f, "requiere") }); return "Tarea actualizada."; });
export const moverTarea = async (id: string, estado: string) => ejecutar((a) => o.cambiarEstadoTarea(a, id, estado));
export const crearHito = async (id: string, f: FormData) => ejecutar(async (a) => { await o.crearHito(a, id, campos(f)); return "Hito agregado."; });
export const alternarHito = async (id: string) => ejecutar((a) => o.alternarHito(a, id));
export const crearEntregable = async (id: string, f: FormData) => ejecutar(async (a) => { await o.crearEntregable(a, id, campos(f)); return "Entregable agregado."; });
export const revisarEntregable = async (id: string, f: FormData) => ejecutar(async (a) => { await o.revisarEntregable(a, id, campos(f)); return "Revisión registrada."; });

/** Formato de texto de una plantilla: "# Fase", "- Tarea | días | entregable", "  - Subtarea". */
export const publicarPlantilla = async (f: FormData) => ejecutar(async (a) => {
  const contenido: { nombre: string; tareas: { titulo: string; dias?: number; entregable?: boolean; subtareas?: string[] }[] }[] = [];
  for (const [i, linea] of (texto(f, "contenido") ?? "").split(/\r?\n/).entries()) {
    const mal = (m: string) => new ErrorValidacion({ contenido: `Línea ${i + 1}: ${m}` });
    if (!linea.trim()) continue;
    if (linea.startsWith("#")) { contenido.push({ nombre: linea.replace(/^#+\s*/, ""), tareas: [] }); continue; }
    const fase = contenido.at(-1);
    if (!fase) throw mal("empieza con una fase, por ejemplo «# Análisis inicial».");
    const m = /^(\s*)-\s+(.+)$/.exec(linea);
    if (!m) throw mal("usa «- Tarea» o «  - Subtarea».");
    if (m[1]) { const t = fase.tareas.at(-1); if (!t) throw mal("la subtarea no tiene una tarea antes."); (t.subtareas ??= []).push(m[2]!.trim()); continue; }
    const [titulo, dias, marca] = m[2]!.split("|").map((x) => x.trim());
    if (dias && !/^\d+$/.test(dias)) throw mal("los días deben ser un número entero.");
    fase.tareas.push({ titulo: titulo!, ...(dias ? { dias: Number(dias) } : {}), ...(marca === "entregable" ? { entregable: true } : {}) });
  }
  const v = await o.guardarPlantilla(a, { ...campos(f), contenido });
  return `Versión ${v.version} publicada. Los proyectos existentes conservan la suya.`;
});

export const subirDocumento = async (destino: { proyectoId?: string; oportunidadId?: string; ambito: d.Ambito }, f: FormData) => ejecutar(async (a) => {
  const enlace = texto(f, "enlace")?.trim();
  const archivo = await archivoDe(f);
  if (enlace && archivo) throw new ErrorValidacion({ enlace: "Elige un archivo o un enlace, no ambos." });
  if (enlace) { await d.vincularEnlace(a, { ...campos(f), ...destino }); return "Enlace vinculado."; }
  if (!archivo) throw new ErrorValidacion({ archivo: "Elige un archivo o indica un enlace." });
  await d.subirArchivo(a, { ...campos(f), ...destino }, archivo);
  return "Documento subido.";
});
export const subirVersion = async (documentoId: string, f: FormData) => ejecutar(async (a) => { const x = await archivoDe(f); if (!x) throw new ErrorValidacion({ archivo: "Elige un archivo." }); await d.subirArchivo(a, {}, x, documentoId); return "Nueva versión subida."; });
export const archivarDocumento = async (id: string) => ejecutar(async (a) => { await d.archivarDocumento(a, id); return "Documento archivado."; });

export const publicar = async (id: string, f: FormData) => ejecutar(async (a) => { const x = await p.publicar(a, id, { ...campos(f), hitos: varios(f, "hitos"), entregables: varios(f, "entregables"), documentos: varios(f, "documentos") }); return `Versión ${x.version} publicada en el portal.`; });
export const retirar = async (id: string) => ejecutar(async (a) => { await p.retirarPublicacion(a, id); return "Publicación retirada del portal."; });
export const crearAcceso = async (proyectoId: string, f: FormData) => ejecutar(async (a) => { const x = await p.crearAcceso(a, { ...campos(f), proyectos: [proyectoId, ...varios(f, "proyectos")] }); return { revelar: { titulo: "Enlace de acceso", valor: x.enlace, nota: "Cópialo ahora y envíalo por un canal seguro. SOREN no lo guarda y no podrá volver a mostrarlo." } }; });
export const revocarAcceso = async (id: string) => ejecutar(async (a) => { await p.revocarAcceso(a, id); return "Acceso revocado. Sus sesiones quedaron cerradas."; });
