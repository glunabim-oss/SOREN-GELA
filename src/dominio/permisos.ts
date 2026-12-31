export const PERMISOS = {
  "comercial.leer": "Ver clientes, oportunidades y presupuestos",
  "comercial.editar": "Crear y modificar registros comerciales",
  "comercial.aprobar": "Aprobar presupuestos",
  "comercial.adjudicar": "Adjudicar y crear el proyecto",
  "finanzas.leer": "Ver cuotas, cobros, liquidaciones y gastos",
  "finanzas.editar": "Registrar cobros, gastos y acuerdos",
  "finanzas.liquidar": "Registrar pagos a participantes",
  "proyectos.leer": "Ver los proyectos en los que participa",
  "proyectos.leer_todos": "Ver todos los proyectos",
  "proyectos.editar": "Modificar proyectos, equipo y entregables",
  "tareas.editar": "Crear y actualizar tareas",
  "documentos.editar": "Subir y vincular documentos",
  "portal.publicar": "Publicar avances y gestionar accesos de clientes",
  "direccion.leer": "Ver indicadores, actividad y supervisión",
  "direccion.aprobar": "Resolver propuestas pendientes",
  "propuestas.crear": "Proponer cambios para aprobación",
  "tableros.columnas": "Agregar columnas propias y compartir vistas en los tableros de su área",
  "configuracion.administrar": "Administrar usuarios, credenciales e importaciones",
  "soporte.diagnosticar": "Ver el estado técnico, incidentes y paquete de diagnóstico",
  "soporte.reintentar": "Devolver a la cola trabajos técnicos en revisión",
} as const;
export type Permiso = keyof typeof PERMISOS;

const COMUN: Permiso[] = ["proyectos.leer", "tareas.editar", "propuestas.crear"];
export const ROLES = {
  administrador: { nombre: "Administrador", permisos: Object.keys(PERMISOS) as Permiso[] },
  direccion: { nombre: "Dirección", permisos: (Object.keys(PERMISOS) as Permiso[]).filter((p) => p !== "configuracion.administrar" && !p.startsWith("soporte.")) },
  comercial: { nombre: "Comercial", permisos: [...COMUN, "comercial.leer", "comercial.editar", "proyectos.leer_todos", "documentos.editar", "tableros.columnas"] as Permiso[] },
  finanzas: { nombre: "Finanzas", permisos: [...COMUN, "comercial.leer", "finanzas.leer", "finanzas.editar", "finanzas.liquidar", "proyectos.leer_todos", "documentos.editar", "tableros.columnas"] as Permiso[] },
  operaciones: { nombre: "Operaciones", permisos: [...COMUN, "proyectos.leer_todos", "proyectos.editar", "documentos.editar", "portal.publicar", "tableros.columnas"] as Permiso[] },
  // Solo lo técnico: quien da soporte no necesita ver clientes, proyectos ni importes.
  soporte: { nombre: "Soporte técnico", permisos: ["soporte.diagnosticar", "soporte.reintentar"] as Permiso[] },
  colaborador: { nombre: "Colaborador", permisos: [...COMUN, "documentos.editar"] as Permiso[] },
} as const;
export type Rol = keyof typeof ROLES;
export const LISTA_ROLES = Object.keys(ROLES) as [Rol, ...Rol[]];

/**
 * Lo máximo que puede recibir una credencial de servicio (LIV u otra).
 * Aprobar, adjudicar, cobrar, liquidar, publicar y administrar quedan fuera por diseño:
 * para eso existe la propuesta que resuelve una persona.
 */
export const PERMISOS_SERVICIO = [
  "comercial.leer", "finanzas.leer", "proyectos.leer", "proyectos.leer_todos", "tareas.editar", "propuestas.crear",
] as const satisfies readonly Permiso[];

export function permisosDeRoles(roles: readonly string[]): Set<Permiso> {
  return new Set(roles.flatMap((r) => (r in ROLES ? [...ROLES[r as Rol].permisos] : [])));
}
