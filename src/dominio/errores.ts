/** Errores previstos del negocio. Su mensaje se muestra al usuario tal cual. */
export class ErrorNegocio extends Error {
  constructor(mensaje: string, readonly codigo: string = "regla_negocio", readonly estadoHttp: number = 422, readonly campos?: Record<string, string>) {
    super(mensaje);
    this.name = new.target.name;
  }
}
export class ErrorPermiso extends ErrorNegocio {
  constructor(mensaje = "No tienes permiso para realizar esta acción.") { super(mensaje, "sin_permiso", 403); }
}
export class ErrorNoAutenticado extends ErrorNegocio {
  constructor(mensaje = "Debes iniciar sesión.") { super(mensaje, "no_autenticado", 401); }
}
export class ErrorNoEncontrado extends ErrorNegocio {
  constructor(que = "El registro") { super(`${que} no existe o no está disponible para ti.`, "no_encontrado", 404); }
}
export class ErrorConflicto extends ErrorNegocio {
  constructor(mensaje: string, campos?: Record<string, string>) { super(mensaje, "conflicto", 409, campos); }
}
export class ErrorValidacion extends ErrorNegocio {
  constructor(campos: Record<string, string>, mensaje = "Revisa los campos marcados.") { super(mensaje, "validacion", 400, campos); }
}
