import { z } from "zod";
import paquete from "../../package.json";
import { MONEDAS } from "@/dominio/dinero";
import { CATALOGO, type CodigoError } from "@/dominio/errores";
import { claves, TAREA } from "@/dominio/estados";
import type { Permiso } from "@/dominio/permisos";

/**
 * Contrato público de la API v1. De aquí sale la especificación OpenAPI y contra estos esquemas se validan las
 * respuestas reales en los arneses: agregar, quitar o renombrar un campo sin declararlo hace fallar las pruebas.
 *
 * Compatibilidad dentro de v1: se pueden agregar campos y rutas. Quitar, renombrar o cambiar el significado exige v2.
 */
const id = z.uuid(), texto = z.string(), quizas = <S extends z.ZodType>(s: S) => s.nullable(), fecha = z.iso.date(), entero = z.int().nonnegative();
const importe = z.string().regex(/^-?\d+(\.\d{1,4})?$/).describe("Importe decimal como texto, para no perder precisión."), moneda = z.enum(MONEDAS);
const pagina = <S extends z.ZodType>(s: S) => z.strictObject({ datos: z.array(s), pagina: entero, paginas: entero, total: entero });
const tarea = z.strictObject({ id, titulo: texto, detalle: quizas(texto), estado: texto, prioridad: texto, fase_id: quizas(id), padre_id: quizas(id), responsable_id: quizas(id), responsable: quizas(texto), inicio: quizas(fecha), vence: quizas(fecha), requiere: z.array(id) });

export const ESQUEMAS = {
  Actor: z.strictObject({ tipo: z.enum(["usuario", "servicio"]), id, nombre: texto, permisos: z.array(texto) }),
  Clientes: pagina(z.strictObject({ id, nombre: texto, rut: quizas(texto), razon_social: quizas(texto), giro: quizas(texto), estado: texto, oportunidades: entero, proyectos: entero, contacto: quizas(texto) })),
  Oportunidades: pagina(z.strictObject({ id, nombre: texto, cliente: texto, cliente_id: id, estado: texto, tipo: texto, es_licitacion: z.boolean(), responsable_id: quizas(id), responsable: quizas(texto), origen: quizas(texto), motivo_perdida: quizas(texto), cierre_estimado: quizas(fecha), moneda: quizas(moneda), neto: quizas(importe), version: quizas(entero) })),
  Proyectos: pagina(z.strictObject({ id, codigo: texto, nombre: texto, tipo: texto, estado: texto, prioridad: texto, cliente_id: id, cliente: texto, fase_id: quizas(id), fase: quizas(texto), responsable_id: quizas(id), responsable: quizas(texto), inicio: quizas(fecha), termino_previsto: quizas(fecha), tareas: entero, completadas: entero, atrasadas: entero })),
  Proyecto: z.strictObject({ id, codigo: texto, nombre: texto, tipo: texto, cliente: z.strictObject({ id, nombre: texto }), estado: texto, fase: quizas(texto), prioridad: texto, responsable: quizas(texto), alcance: quizas(texto), inicio: quizas(fecha), terminoPrevisto: quizas(fecha), avance: z.strictObject({ tareas: entero, completadas: entero, atrasadas: entero }), plantilla: quizas(texto), actualizadoEn: z.iso.datetime() }),
  Plan: z.strictObject({ fases: z.array(z.strictObject({ id, proyectoId: id, orden: entero, nombre: texto })), datos: z.array(tarea) }),
  Cuotas: pagina(z.strictObject({ id, numero: entero, descripcion: texto, porcentaje: quizas(importe), moneda, neto_pactado: importe, impuesto_pactado: importe, total_pactado: importe, cobrado: importe, fecha_prevista: quizas(fecha), anulada_en: quizas(texto), proyecto_id: id, codigo: texto, proyecto: texto, cliente: texto, cliente_id: id, estado: texto, pendiente: importe })),
  Finanzas: z.strictObject({
    presupuesto: quizas(z.strictObject({ moneda, neto: importe, impuesto: importe, total: importe, version: entero, id })), cuotas: z.array(z.strictObject({ moneda, pactado: importe, cobrado: importe, pendiente: importe })),
    reparto: z.array(z.strictObject({ moneda, corresponde: importe, liquidado: importe })), gastos: z.array(z.strictObject({ moneda, pagado: importe, pendiente: importe })),
  }),
  TareaNueva: z.object({ titulo: z.string().min(1).max(300), detalle: texto.optional(), faseId: id.optional(), padreId: id.optional(), responsableId: id.optional(), inicio: fecha.optional(), vence: fecha.optional(), prioridad: z.enum(["baja", "media", "alta", "critica"]).optional(), requiere: z.array(id).max(30).optional() }),
  TareaCreada: z.looseObject({ id, proyectoId: id, titulo: texto, estado: texto }),
  EstadoTarea: z.object({ estado: z.enum(claves(TAREA)) }),
  TareaCambiada: z.strictObject({ id, estado: texto }),
  PropuestaNueva: z.object({ tipo: z.enum(["tarea.crear", "tarea.estado", "tarea.actualizar", "cuota.reprogramar"]), datos: z.record(texto, z.unknown()).describe("Los de la operación propuesta. tarea.crear: proyectoId y los de una tarea nueva. tarea.estado: tareaId y estado. tarea.actualizar: tareaId, titulo y los demás campos. cuota.reprogramar: cuotaId, fechaPrevista y motivo."), justificacion: z.string().min(1).max(2000) }),
  Propuesta: z.looseObject({ id, tipo: texto, estado: z.enum(["pendiente", "aprobada", "rechazada"]), proyectoId: quizas(id), justificacion: texto, resolucion: quizas(texto) }),
  Error: z.strictObject({ error: z.strictObject({ codigo: z.enum(Object.keys(CATALOGO) as [CodigoError, ...CodigoError[]]), mensaje: texto, campos: z.record(texto, texto).optional(), correlacion: texto.describe("Código para rastrear la solicitud con soporte.") }) }),
} as const;
type Esquema = keyof typeof ESQUEMAS;
interface Ruta { metodo: "get" | "post" | "patch"; ruta: string; resumen: string; permiso?: Permiso; operacion?: string; entrada?: Esquema; salida: Esquema; exito?: 201; lista?: true }
export const RUTAS: readonly Ruta[] = [
  { metodo: "get", ruta: "/yo", resumen: "Identidad y alcance de la credencial", salida: "Actor" },
  { metodo: "get", ruta: "/clientes", resumen: "Cartera de clientes", permiso: "comercial.leer", salida: "Clientes", lista: true },
  { metodo: "get", ruta: "/oportunidades", resumen: "Oportunidades y licitaciones", permiso: "comercial.leer", salida: "Oportunidades", lista: true },
  { metodo: "get", ruta: "/proyectos", resumen: "Proyectos visibles", permiso: "proyectos.leer", salida: "Proyectos", lista: true },
  { metodo: "get", ruta: "/proyectos/{id}", resumen: "Ficha de un proyecto", permiso: "proyectos.leer", salida: "Proyecto" },
  { metodo: "get", ruta: "/proyectos/{id}/tareas", resumen: "Fases y tareas", permiso: "proyectos.leer", salida: "Plan" },
  { metodo: "post", ruta: "/proyectos/{id}/tareas", resumen: "Crear una tarea", permiso: "tareas.editar", operacion: "operaciones.crearTarea", entrada: "TareaNueva", salida: "TareaCreada", exito: 201 },
  { metodo: "get", ruta: "/proyectos/{id}/cuotas", resumen: "Cuotas pactadas y su cobro", permiso: "finanzas.leer", salida: "Cuotas" },
  { metodo: "get", ruta: "/proyectos/{id}/finanzas", resumen: "Resumen financiero", permiso: "finanzas.leer", salida: "Finanzas" },
  { metodo: "patch", ruta: "/tareas/{id}", resumen: "Cambiar el estado de una tarea", permiso: "tareas.editar", operacion: "operaciones.cambiarEstadoTarea", entrada: "EstadoTarea", salida: "TareaCambiada" },
  { metodo: "post", ruta: "/propuestas", resumen: "Proponer un cambio que decide una persona", permiso: "propuestas.crear", operacion: "direccion.crearPropuesta", entrada: "PropuestaNueva", salida: "Propuesta", exito: 201 },
  { metodo: "get", ruta: "/propuestas/{id}", resumen: "Consultar una propuesta propia", salida: "Propuesta" },
];

export function especificacion() {
  const ref = (e: Esquema) => ({ content: { "application/json": { schema: { $ref: `#/components/schemas/${e}` } } } });
  const falla = (http: number) => ({ description: Object.entries(CATALOGO).filter(([, c]) => c.http === http).map(([k, c]) => `${k}: ${c.significado}`).join(" "), ...ref("Error") });
  const parametro = (name: string, donde: "path" | "query" | "header", schema: object, required = false, description?: string) => ({ name, in: donde, required, schema, ...(description && { description }) });
  const paths: Record<string, Record<string, unknown>> = {};
  for (const r of RUTAS) {
    const errores = [401, ...(r.permiso ? [403] : []), ...(r.ruta.includes("{id}") || r.entrada ? [404] : []), ...(r.entrada ? [400, 409, 413, 422] : []), 500, 503].sort();
    (paths[r.ruta] ??= {})[r.metodo] = {
      operationId: r.operacion ?? `consultar.${r.salida}`, summary: r.resumen, description: r.permiso ? `Requiere el permiso \`${r.permiso}\`.` : undefined,
      parameters: [
        ...(r.ruta.includes("{id}") ? [parametro("id", "path", { type: "string", format: "uuid" }, true)] : []),
        ...(r.lista ? [parametro("q", "query", { type: "string" }), parametro("estado", "query", { type: "string" }), parametro("pagina", "query", { type: "integer", minimum: 1 })] : []),
        ...(r.entrada ? [parametro("Idempotency-Key", "header", { type: "string", maxLength: 200 }, true, "Repetir la misma petición devuelve la primera respuesta sin repetir el efecto. Se recuerda 7 días.")] : []),
        parametro("X-Solicitud", "header", { type: "string", pattern: "^[\\w-]{8,64}$" }, false, "Identificador propio de quien llama. Queda en el registro técnico junto a la correlación de SOREN."),
      ],
      ...(r.entrada && { requestBody: { required: true, ...ref(r.entrada) } }),
      responses: { [r.exito ?? 200]: { description: "Correcto", headers: { "X-Correlacion": { description: "Código para rastrear la solicitud.", schema: { type: "string" } } }, ...ref(r.salida) }, ...Object.fromEntries(errores.map((e) => [e, falla(e)])) },
    };
  }
  return {
    openapi: "3.1.0", info: { title: "SOREN API", version: paquete.version, description: "Mismos casos de uso y reglas que la interfaz. Los alcances de un servicio excluyen aprobar, adjudicar, registrar cobros, liquidar, publicar y administrar." },
    servers: [{ url: "/api/v1" }], security: [{ credencial: [] }], paths,
    components: { securitySchemes: { credencial: { type: "http", scheme: "bearer", description: "Credencial de servicio creada en Configuración." } }, schemas: Object.fromEntries(Object.entries(ESQUEMAS).map(([k, s]) => { const { $schema: _, ...j } = z.toJSONSchema(s, { io: "input" }); return [k, j]; })) },
  };
}
