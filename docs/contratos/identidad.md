# Módulo identidad

> Generado desde el código con `npm run docs:generar`. No se edita a mano; el control de auditoría detecta si se desvía.

Cuentas, claves, sesiones, credenciales de servicio y límite de intentos.

**Tablas que controla:** `organizaciones`, `usuarios`, `membresias`, `sesiones`, `ingresos_pendientes`, `intentos_acceso`, `credenciales_servicio`

**Escrituras acordadas en tablas de otro módulo:**

- `portal_sesiones`: La limpieza periódica borra las vencidas.
- `idempotencia`: La limpieza periódica borra las de más de 7 días.

**Módulos que puede usar:** `nucleo`

**Reglas que protege:**

- Claves, sesiones y credenciales se guardan como huella.
- Desactivar una cuenta o cambiar su clave cierra sus sesiones.
- Una credencial de servicio nunca supera su techo de permisos, aunque se altere la fila.
- Nadie se quita a sí mismo la administración.

**Transacciones:** El cambio de clave o de cuenta y el cierre de sus sesiones se confirman juntos.

## Operaciones

| Operación | Permisos | Errores | Eventos de auditoría | Al repetir |
|---|---|---|---|---|
| [iniciarSesion](#iniciarsesion) | Condición | `no_autenticado`, `demasiados_intentos` | `sesion.iniciar` | Cada vez abre otra sesión. |
| [cambiarClave](#cambiarclave) | Condición | `validacion` | `usuario.cambiar_clave` | La segunda vez falla: la clave actual ya cambió. |
| [crearUsuario](#crearusuario) | `configuracion.administrar` | `sin_permiso`, `validacion`, `conflicto` | `usuario.crear` | La segunda vez da conflicto. |
| [actualizarMembresia](#actualizarmembresia) | `configuracion.administrar` | `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio` | `usuario.actualizar` | Segura: queda igual. |
| [crearCredencial](#crearcredencial) | `configuracion.administrar` | `sin_permiso`, `validacion` | `credencial.crear` | Cada vez crea otra credencial. |
| [revocarCredencial](#revocarcredencial) | `configuracion.administrar` | `sin_permiso`, `no_encontrado` | `credencial.revocar` | La segunda vez da no_encontrado. |

### iniciarSesion

Comprueba correo y clave. Abre una sesión de 12 horas o, si la persona tiene segundo factor, espera su código.

- **Entrada:** Correo y clave.
- **Actor:** Conocer la clave de una cuenta activa.
- **Precondiciones:** No se superó el límite por cuenta ni por dirección.
- **Resultado:** La sesión, o un ingreso pendiente de 10 minutos que solo sirve para escribir el código.
- **Errores:** `no_autenticado`, `demasiados_intentos`
- **Repetición:** Cada vez abre otra sesión.
- **Concurrencia:** No compite con otras operaciones.
- **Auditoría:** `sesion.iniciar`

### cambiarClave

Cambia la clave propia y cierra todas las sesiones de la cuenta.

- **Entrada:** Clave actual y nueva.
- **Actor:** La propia persona.
- **Precondiciones:** La clave actual es correcta. La nueva tiene al menos 12 caracteres.
- **Resultado:** Sin contenido.
- **Errores:** `validacion`
- **Repetición:** La segunda vez falla: la clave actual ya cambió.
- **Concurrencia:** Sin bloqueo: si dos personas editan el mismo campo, queda el último valor y la auditoría conserva ambos.
- **Auditoría:** `usuario.cambiar_clave`

### crearUsuario

Crea una cuenta con clave inicial.

- **Entrada:** Correo, nombre y roles.
- **Actor:** `configuracion.administrar`
- **Precondiciones:** El correo no está en uso.
- **Resultado:** La clave inicial, que se muestra una vez.
- **Errores:** `sin_permiso`, `validacion`, `conflicto`
- **Repetición:** La segunda vez da conflicto.
- **Concurrencia:** La unicidad la garantiza la base.
- **Auditoría:** `usuario.crear`

### actualizarMembresia

Cambia los roles de una cuenta o la desactiva.

- **Entrada:** Cuenta, roles y si está activa.
- **Actor:** `configuracion.administrar`
- **Precondiciones:** Nadie se quita a sí mismo la administración.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio`
- **Efectos secundarios:** Al desactivar, cierra sus sesiones.
- **Repetición:** Segura: queda igual.
- **Concurrencia:** Sin bloqueo: si dos personas editan el mismo campo, queda el último valor y la auditoría conserva ambos.
- **Auditoría:** `usuario.actualizar`

### crearCredencial

Crea una credencial de servicio con alcance y vencimiento.

- **Entrada:** Nombre, permisos y días.
- **Actor:** `configuracion.administrar`
- **Precondiciones:** Los permisos están dentro del techo para servicios.
- **Resultado:** El secreto, que se muestra una vez.
- **Errores:** `sin_permiso`, `validacion`
- **Repetición:** Cada vez crea otra credencial.
- **Concurrencia:** No compite con otras operaciones.
- **Auditoría:** `credencial.crear`

### revocarCredencial

Inutiliza una credencial de inmediato.

- **Entrada:** Credencial.
- **Actor:** `configuracion.administrar`
- **Precondiciones:** Está vigente.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `no_encontrado`
- **Repetición:** La segunda vez da no_encontrado.
- **Concurrencia:** El resultado es el mismo en cualquier orden.
- **Auditoría:** `credencial.revocar`
