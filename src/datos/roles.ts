import pg from "pg";

/**
 * Privilegios de cada proceso en la base. Las migraciones los aplican completos en cada ejecución: lo que no
 * figura aquí no se concede. El dueño de las tablas (`_migraciones`) no lo usa ningún proceso que atienda usuarios.
 *
 * Letras: s = leer, i = insertar, u = modificar, d = borrar. Entre paréntesis, solo esas columnas.
 * Bloquear una fila (for update) exige poder modificar alguna columna: por eso liquidacion_partes tiene u(id), que un disparador rechaza igual.
 */
export const ROLES_BD = ["gestion", "worker", "portal", "respaldo"] as const;
export type RolBd = (typeof ROLES_BD)[number];
type Privilegios = Partial<Record<RolBd, string>>;

export const TABLAS: Record<string, Privilegios> = {
  organizaciones: { gestion: "s u(exige_segundo_factor)", worker: "s", portal: "s(id,nombre,es_demostracion)" },
  usuarios: { gestion: "siu" }, membresias: { gestion: "siu" }, credenciales_servicio: { gestion: "siu" },
  sesiones: { gestion: "sid u(con_segundo_factor)", worker: "s(expira_en) d" }, ingresos_pendientes: { gestion: "sid", worker: "s(expira_en) d" },
  segundos_factores: { gestion: "siud" }, codigos_respaldo: { gestion: "siud" },
  intentos_acceso: { gestion: "sid", worker: "s(creado_en) d", portal: "si" },
  clientes: { gestion: "siu", portal: "s(id,nombre)" },
  contactos: { gestion: "siu" }, oportunidades: { gestion: "siu", worker: "s" }, seguimientos: { gestion: "si" },
  presupuestos: { gestion: "siu", worker: "s" }, presupuesto_hitos: { gestion: "sid" },
  correlativos: { gestion: "siu" }, plantillas: { gestion: "siu" }, plantilla_versiones: { gestion: "si" },
  proyectos: { gestion: "siu", worker: "s" }, proyecto_miembros: { gestion: "siud" }, proyecto_fases: { gestion: "si" },
  tareas: { gestion: "siu", worker: "s" }, tarea_dependencias: { gestion: "sid" }, hitos: { gestion: "siu" },
  entregables: { gestion: "siu" }, entregable_revisiones: { gestion: "si" },
  documentos: { gestion: "siu" }, documento_versiones: { gestion: "si", portal: "s(id,clave_almacen,nombre_archivo,tipo_mime,bytes)" },
  cuotas: { gestion: "si u(fecha_prevista,anulada_en,anulada_motivo,actualizado_en)", worker: "s" },
  cobros: { gestion: "si u(documento_id,anulado_en,anulado_motivo)", worker: "s" },
  cobro_aplicaciones: { gestion: "si", worker: "s" }, participantes: { gestion: "siu" },
  acuerdos: { gestion: "si", worker: "s" }, acuerdo_partes: { gestion: "si", worker: "s" },
  liquidaciones: { gestion: "si", worker: "s" }, liquidacion_partes: { gestion: "si u(id)", worker: "s" }, liquidacion_pagos: { gestion: "si", worker: "s" },
  gastos: { gestion: "siu", worker: "s" }, comentarios: { gestion: "si" },
  columnas_propias: { gestion: "siu" }, columna_opciones: { gestion: "siu" }, columna_valores: { gestion: "siud" }, vistas: { gestion: "siud" },
  auditoria: { gestion: "si", portal: "i" },
  propuestas: { gestion: "siu" }, alertas: { gestion: "s", worker: "siud" }, idempotencia: { gestion: "si", worker: "s(creado_en) d" },
  trabajos: { gestion: "siu", worker: "siud" }, trabajo_intentos: { gestion: "s", worker: "siud" },
  incidentes: { gestion: "s u(resuelto_en)", worker: "s u(resuelto_en) d" }, procesos: { gestion: "s", worker: "sd" },
  respaldos: { gestion: "s", worker: "s", respaldo: "si" }, despliegue_eventos: { gestion: "s", worker: "s", respaldo: "si" }, alertas_tecnicas: { gestion: "s", worker: "siud" },
  portal_accesos: { gestion: "siu", portal: "s(id,organizacion_id,cliente_id,nombre,token_hash,expira_en,revocado_en) u(ultimo_uso_en)" },
  portal_acceso_proyectos: { gestion: "si", portal: "s" },
  portal_sesiones: { gestion: "sd", worker: "s(expira_en) d", portal: "sid" },
  publicaciones: { gestion: "si u(retirada_en)", portal: "s(id,proyecto_id,version,contenido,publicado_en,retirada_en)" },
  publicacion_documentos: { gestion: "si", portal: "s" },
  referencias_externas: { gestion: "si" }, importaciones: { gestion: "si" }, importacion_registros: { gestion: "siu" },
  cuotas_situacion: { gestion: "s", worker: "s" }, flujo_caja: { gestion: "s", worker: "s" },
};
const FUNCIONES = ["registrar_incidente(text,text,text,text,text,text,text,uuid,text,text,text,text)", "registrar_latido(text,text,text,text,text,timestamptz,jsonb,boolean)"];
const PALABRA: Record<string, string> = { s: "SELECT", i: "INSERT", u: "UPDATE", d: "DELETE" };

/** "si u(a,b)" → ["SELECT", "INSERT", "UPDATE (a, b)"] */
export const interpretarPrivilegios = (texto: string) => [...texto.matchAll(/([siud])(?:\(([^)]+)\))?/g)].map((m) => PALABRA[m[1]!]! + (m[2] ? ` (${m[2].split(",").map((c) => pg.escapeIdentifier(c.trim())).join(", ")})` : ""));

/** Aplica la matriz en una sola transacción. Devuelve los roles que existían; en desarrollo puede no haber ninguno. */
export async function aplicarRoles(cliente: pg.Client, prefijo = process.env.ROLES_BD_PREFIJO ?? "soren"): Promise<RolBd[]> {
  const nombres = ROLES_BD.map((r) => `${prefijo}_${r}`);
  const existentes = new Set((await cliente.query("select rolname from pg_roles where rolname = any($1)", [nombres])).rows.map((r) => r.rolname as string));
  const aplicados = ROLES_BD.filter((r) => existentes.has(`${prefijo}_${r}`));
  await cliente.query("begin");
  try {
    await cliente.query("REVOKE CREATE ON SCHEMA public FROM PUBLIC");
    for (const r of aplicados) {
      const rol = pg.escapeIdentifier(`${prefijo}_${r}`);
      await cliente.query(`REVOKE ALL ON ALL TABLES IN SCHEMA public FROM ${rol}; REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM ${rol}; GRANT USAGE ON SCHEMA public TO ${rol}`);
      for (const [tabla, p] of Object.entries(TABLAS)) if (p[r]) await cliente.query(`GRANT ${interpretarPrivilegios(p[r]!).join(", ")} ON public.${pg.escapeIdentifier(tabla)} TO ${rol}`);
      // Copiar la base exige leerla completa, incluido el historial de migraciones; no puede modificar nada más que su propio registro.
      if (r === "respaldo") await cliente.query(`GRANT SELECT ON ALL TABLES IN SCHEMA public TO ${rol}; GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO ${rol}; GRANT USAGE ON SCHEMA drizzle TO ${rol}; GRANT SELECT ON ALL TABLES IN SCHEMA drizzle TO ${rol}; GRANT SELECT ON ALL SEQUENCES IN SCHEMA drizzle TO ${rol}`);
      // Para comparar el esquema de la base con el que espera la versión instalada.
      if (r === "gestion" || r === "worker") await cliente.query(`GRANT USAGE ON SCHEMA drizzle TO ${rol}; GRANT SELECT ON drizzle.__drizzle_migrations TO ${rol}`);
      if (r !== "respaldo") for (const f of FUNCIONES) await cliente.query(`GRANT EXECUTE ON FUNCTION public.${f} TO ${rol}`);
    }
    await cliente.query("commit");
  } catch (e) { await cliente.query("rollback"); throw e; }
  return aplicados;
}
