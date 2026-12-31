/**
 * Catálogo de errores. Cada código que puede recibir una persona o una integración está aquí, con su significado
 * y quién lo resuelve. El mensaje concreto lo escribe cada regla; el código no cambia aunque cambie el texto.
 */
export const CATALOGO = {
  validacion: { http: 400, significado: "Un dato falta o no es válido.", resuelve: "Quien envía los datos. `campos` indica cuáles." },
  numero_invalido: { http: 400, significado: "Un importe o porcentaje no es un número admitido.", resuelve: "Quien envía los datos." },
  decimales_invalidos: { http: 400, significado: "El importe tiene más decimales que su moneda.", resuelve: "Quien envía los datos." },
  falta_idempotencia: { http: 400, significado: "La escritura no incluye Idempotency-Key.", resuelve: "La integración." },
  no_autenticado: { http: 401, significado: "No hay una sesión o credencial vigente.", resuelve: "La persona vuelve a ingresar; en la API, se renueva la credencial." },
  sin_permiso: { http: 403, significado: "El actor no tiene el permiso necesario.", resuelve: "Un administrador, si corresponde darlo." },
  no_encontrado: { http: 404, significado: "El registro no existe o el actor no puede verlo. No se distingue entre ambos.", resuelve: "Quien consulta." },
  conflicto: { http: 409, significado: "Choca con un registro existente: código, referencia, RUT o nombre repetido.", resuelve: "Quien envía los datos." },
  cuerpo_excesivo: { http: 413, significado: "El cuerpo supera el tamaño admitido.", resuelve: "La integración." },
  regla_negocio: { http: 422, significado: "La operación no se permite en la situación actual del registro.", resuelve: "Quien opera, según explica el mensaje." },
  transicion_invalida: { http: 422, significado: "El registro no puede pasar de su estado actual al pedido.", resuelve: "Quien opera." },
  dependencia_pendiente: { http: 422, significado: "La tarea requiere otra que no ha terminado.", resuelve: "Quien opera." },
  subtareas_abiertas: { http: 422, significado: "La tarea tiene subtareas sin resolver.", resuelve: "Quien opera." },
  tareas_abiertas: { http: 422, significado: "El proyecto tiene tareas sin resolver y no puede terminarse.", resuelve: "Quien opera." },
  presupuesto_vencido: { http: 422, significado: "El presupuesto venció y falta confirmar que se acepta igualmente.", resuelve: "Quien aprueba." },
  conversion_no_disponible: { http: 422, significado: "No hay conversión definida entre esas monedas.", resuelve: "Quien opera." },
  sin_acuerdo: { http: 422, significado: "El proyecto no tiene acuerdo de reparto vigente en la fecha del cobro.", resuelve: "Finanzas define el acuerdo." },
  porcentajes_incompletos: { http: 422, significado: "Los porcentajes no suman 100 %.", resuelve: "Quien opera." },
  cobro_distribuido: { http: 422, significado: "El cobro ya se distribuyó y no se puede anular desde la interfaz.", resuelve: "Finanzas, con revisión manual." },
  limite_reintentos: { http: 422, significado: "El trabajo ya se reintentó a mano el máximo de veces.", resuelve: "Soporte investiga la causa antes de insistir." },
  demasiados_intentos: { http: 429, significado: "Se superó el límite de intentos de ingreso.", resuelve: "Quien ingresa espera el plazo indicado." },
  interno: { http: 500, significado: "Fallo no previsto. No se guardó nada de esa operación.", resuelve: "Soporte, con el código de correlación." },
  archivo_ausente: { http: 500, significado: "El documento está registrado, pero su archivo no aparece en el almacenamiento.", resuelve: "Soporte: ver almacenamiento-no-disponible." },
  permiso_de_base: { http: 500, significado: "El proceso intentó algo que su usuario de base de datos no tiene permitido.", resuelve: "Soporte: ver error-de-permisos." },
  base_no_disponible: { http: 503, significado: "La base de datos no responde.", resuelve: "Soporte: ver base-de-datos-no-disponible." },
  almacen_no_disponible: { http: 503, significado: "El almacenamiento de archivos no responde.", resuelve: "Soporte: ver almacenamiento-no-disponible." },
  transaccion_rechazada: { http: 503, significado: "La base deshizo la operación por competir con otra. Es seguro repetirla.", resuelve: "Quien opera, reintentando." },
  tiempo_agotado: { http: 503, significado: "La base tardó demasiado y canceló la operación.", resuelve: "Soporte, si se repite." },
  espacio_agotado: { http: 503, significado: "El servidor no tiene espacio para escribir.", resuelve: "Soporte: ver disco-lleno." },
} as const satisfies Record<string, { http: number; significado: string; resuelve: string }>;
export type CodigoError = keyof typeof CATALOGO;

/** Errores previstos del negocio. Su mensaje se muestra al usuario tal cual. */
export class ErrorNegocio extends Error {
  readonly estadoHttp: number;
  constructor(mensaje: string, readonly codigo: CodigoError = "regla_negocio", readonly campos?: Record<string, string>) {
    super(mensaje);
    this.name = new.target.name;
    this.estadoHttp = CATALOGO[codigo].http;
  }
}
export class ErrorPermiso extends ErrorNegocio {
  constructor(mensaje = "No tienes permiso para realizar esta acción.") { super(mensaje, "sin_permiso"); }
}
export class ErrorNoAutenticado extends ErrorNegocio {
  constructor(mensaje = "Debes iniciar sesión.") { super(mensaje, "no_autenticado"); }
}
export class ErrorNoEncontrado extends ErrorNegocio {
  constructor(que = "El registro") { super(`${que} no existe o no está disponible para ti.`, "no_encontrado"); }
}
export class ErrorConflicto extends ErrorNegocio {
  constructor(mensaje: string, campos?: Record<string, string>) { super(mensaje, "conflicto", campos); }
}
export class ErrorValidacion extends ErrorNegocio {
  constructor(campos: Record<string, string>, mensaje = "Revisa los campos marcados.") { super(mensaje, "validacion", campos); }
}
/** Una dependencia externa falló. No es culpa de quien opera: se informa así y se registra como incidente. */
export class ErrorDependencia extends ErrorNegocio {
  constructor(readonly dependencia: "base" | "almacen" | "avisos", codigo: CodigoError, mensaje: string, causa?: unknown) { super(mensaje, codigo); this.cause = causa; }
}
