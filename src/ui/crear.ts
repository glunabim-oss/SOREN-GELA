import type { Permiso } from "@/dominio/permisos";
import type { Area } from "./escena/pisos";

/** Todo lo que se puede ingresar desde «Crear», por departamento. La clave es la dirección: /crear/pago. */
export const CREAR = {
  cliente: { area: "comercial", texto: "Cliente", titulo: "Cliente nuevo", permiso: "comercial.editar" },
  oportunidad: { area: "comercial", texto: "Oportunidad", titulo: "Oportunidad nueva", permiso: "comercial.editar" },
  presupuesto: { area: "comercial", texto: "Presupuesto", titulo: "Presupuesto nuevo", permiso: "comercial.editar", nota: "Escribe el neto y cómo se paga: SOREN calcula el impuesto, el total y las cuotas." },
  seguimiento: { area: "comercial", texto: "Seguimiento", titulo: "Registrar un seguimiento", permiso: "comercial.editar" },
  proyecto: { area: "operaciones", texto: "Proyecto", titulo: "Ingresar un proyecto", permiso: "proyectos.editar", nota: "Para un proyecto que ya está en marcha o se acordó sin presupuesto en SOREN. Los demás nacen solos al ganar una oportunidad." },
  tarea: { area: "operaciones", texto: "Tarea de proyecto", titulo: "Tarea de proyecto", permiso: "tareas.editar" },
  entregable: { area: "operaciones", texto: "Entregable", titulo: "Entregable nuevo", permiso: "proyectos.editar" },
  pago: { area: "finanzas", texto: "Pago recibido", titulo: "Registrar un pago recibido", permiso: "finanzas.editar", nota: "Registra solo dinero que ya llegó. Si pagaron una parte, el resto sigue por cobrar." },
  cuota: { area: "finanzas", texto: "Cuota por cobrar", titulo: "Cuota por cobrar", permiso: "finanzas.editar", nota: "Para un adicional o un proyecto ingresado directamente. Es una previsión: todavía no es dinero recibido." },
  liquidacion: { area: "finanzas", texto: "Pago a participante", titulo: "Pago a un participante", permiso: "finanzas.liquidar", nota: "Registra solo transferencias ya realizadas." },
  gasto: { area: "finanzas", texto: "Gasto o rendición", titulo: "Gasto o rendición", permiso: "finanzas.editar" },
  "tarea-general": { area: "direccion", texto: "Tarea general", titulo: "Tarea general", permiso: "tareas.editar", nota: "Un compromiso que no pertenece a un proyecto." },
} as const satisfies Record<string, { area: Area; texto: string; titulo: string; permiso: Permiso; nota?: string }>;
export type QueCrear = keyof typeof CREAR;
