# Módulo segundofactor

> Generado desde el código con `npm run docs:generar`. No se edita a mano; el control de auditoría detecta si se desvía.

Segundo factor: código temporal del celular, códigos de respaldo y exigencia por organización.

**Tablas que controla:** `segundos_factores`, `codigos_respaldo`

**Escrituras acordadas en tablas de otro módulo:**

- `sesiones`: Activar o restablecer cierra las que no presentaron el factor.
- `ingresos_pendientes`: Se consumen al completar el ingreso.
- `intentos_acceso`: Un código correcto borra los intentos anteriores.
- `organizaciones`: Solo si exige el segundo factor.

**Módulos que puede usar:** `nucleo`, `identidad`

**Reglas que protege:**

- Una sesión que no presentó el factor activo no vale, sin importar cómo se abrió.
- Un código sirve una sola vez.
- El secreto se guarda cifrado con una clave que no está en la base.
- Cambiar o quitar un factor activo exige un código, no solo una sesión abierta.
- Nadie restablece el suyo.

**Transacciones:** Gastar un código es una sola instrucción y ocurre antes de la operación que protege: si esta falla, el código ya no sirve. Activar, emitir códigos y cerrar las demás sesiones se confirman juntos.

## Operaciones

| Operación | Permisos | Errores | Eventos de auditoría | Al repetir |
|---|---|---|---|---|
| [completarIngreso](#completaringreso) | Condición | `no_autenticado`, `validacion`, `demasiados_intentos` | `sesion.iniciar`, `segundo_factor.rechazar`, `segundo_factor.usar_respaldo` | La segunda vez se rechaza: el código y el ingreso ya se usaron. |
| [preparar](#preparar) | Condición | `sin_permiso`, `validacion`, `demasiados_intentos` | `segundo_factor.rechazar`, `segundo_factor.usar_respaldo` | Reemplaza el QR anterior. |
| [activar](#activar) | Condición | `sin_permiso`, `validacion`, `regla_negocio` | `segundo_factor.activar` | La segunda vez se rechaza: el QR ya se usó. |
| [renovarCodigos](#renovarcodigos) | Condición | `sin_permiso`, `validacion`, `regla_negocio`, `demasiados_intentos` | `segundo_factor.renovar_respaldo`, `segundo_factor.rechazar`, `segundo_factor.usar_respaldo` | Cada vez anula los anteriores y exige otro código. |
| [desactivar](#desactivar) | Condición | `sin_permiso`, `validacion`, `regla_negocio`, `demasiados_intentos` | `segundo_factor.desactivar`, `segundo_factor.rechazar`, `segundo_factor.usar_respaldo` | La segunda vez se rechaza: ya no hay códigos válidos. |
| [restablecer](#restablecer) | `configuracion.administrar` | `sin_permiso`, `no_encontrado`, `regla_negocio` | `segundo_factor.restablecer` | La segunda vez da no_encontrado. |
| [definirExigencia](#definirexigencia) | `configuracion.administrar` | `sin_permiso` | `segundo_factor.exigir` | Segura: queda igual y no agrega eventos. |

### completarIngreso

Comprueba el código y abre la sesión.

- **Entrada:** Ingreso pendiente y código del celular o de respaldo.
- **Actor:** Haber escrito la clave correcta hace menos de 10 minutos.
- **Precondiciones:** La cuenta sigue activa. No se superaron 5 códigos en 15 minutos.
- **Resultado:** La sesión.
- **Errores:** `no_autenticado`, `validacion`, `demasiados_intentos`
- **Efectos secundarios:** Gasta el código. Un código equivocado queda en la actividad: alguien conoce la clave.
- **Repetición:** La segunda vez se rechaza: el código y el ingreso ya se usaron.
- **Concurrencia:** De dos usos simultáneos del mismo código, solo uno abre sesión.
- **Auditoría:** `sesion.iniciar`, `segundo_factor.rechazar`, `segundo_factor.usar_respaldo`

### preparar

Genera el código QR para asociar un celular.

- **Entrada:** Un código vigente, solo si ya tiene un factor activo.
- **Actor:** La propia persona.
- **Precondiciones:** Con un factor activo, el código es correcto.
- **Resultado:** Sin contenido. El QR se ve durante 10 minutos.
- **Errores:** `sin_permiso`, `validacion`, `demasiados_intentos`
- **Efectos secundarios:** El factor activo sigue vigente hasta confirmar el nuevo.
- **Repetición:** Reemplaza el QR anterior.
- **Concurrencia:** Sin bloqueo: si dos personas editan el mismo campo, queda el último valor y la auditoría conserva ambos.
- **Auditoría:** `segundo_factor.rechazar`, `segundo_factor.usar_respaldo`

### activar

Confirma el celular con su primer código.

- **Entrada:** Código que muestra el celular.
- **Actor:** La propia persona.
- **Precondiciones:** El QR tiene menos de 10 minutos.
- **Resultado:** Diez códigos de respaldo, que se muestran una vez.
- **Errores:** `sin_permiso`, `validacion`, `regla_negocio`
- **Efectos secundarios:** Cierra las demás sesiones de la persona. Anula los códigos de respaldo anteriores.
- **Repetición:** La segunda vez se rechaza: el QR ya se usó.
- **Concurrencia:** Bloquea el factor de la persona.
- **Auditoría:** `segundo_factor.activar`

### renovarCodigos

Reemplaza los códigos de respaldo.

- **Entrada:** Código vigente.
- **Actor:** La propia persona.
- **Precondiciones:** Tiene un factor activo.
- **Resultado:** Diez códigos nuevos, que se muestran una vez.
- **Errores:** `sin_permiso`, `validacion`, `regla_negocio`, `demasiados_intentos`
- **Repetición:** Cada vez anula los anteriores y exige otro código.
- **Concurrencia:** Bloquea el factor de la persona.
- **Auditoría:** `segundo_factor.renovar_respaldo`, `segundo_factor.rechazar`, `segundo_factor.usar_respaldo`

### desactivar

Quita el segundo factor propio.

- **Entrada:** Código vigente.
- **Actor:** La propia persona, si la organización no lo exige.
- **Precondiciones:** La organización no lo exige.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `validacion`, `regla_negocio`, `demasiados_intentos`
- **Repetición:** La segunda vez se rechaza: ya no hay códigos válidos.
- **Concurrencia:** El resultado es el mismo en cualquier orden.
- **Auditoría:** `segundo_factor.desactivar`, `segundo_factor.rechazar`, `segundo_factor.usar_respaldo`

### restablecer

Quita el segundo factor de otra persona que perdió su celular y sus códigos.

- **Entrada:** Cuenta.
- **Actor:** `configuracion.administrar`
- **Precondiciones:** No es la propia cuenta. La cuenta tiene un factor.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `no_encontrado`, `regla_negocio`
- **Efectos secundarios:** Cierra todas sus sesiones. Si la organización lo exige, deberá activar uno nuevo al ingresar.
- **Repetición:** La segunda vez da no_encontrado.
- **Concurrencia:** El resultado es el mismo en cualquier orden.
- **Auditoría:** `segundo_factor.restablecer`

### definirExigencia

Decide si todas las personas deben usar segundo factor.

- **Entrada:** Si se exige.
- **Actor:** `configuracion.administrar`
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`
- **Efectos secundarios:** Al exigirlo, quien no lo tenga debe activarlo antes de seguir usando SOREN.
- **Repetición:** Segura: queda igual y no agrega eventos.
- **Concurrencia:** Sin bloqueo: si dos personas editan el mismo campo, queda el último valor y la auditoría conserva ambos.
- **Auditoría:** `segundo_factor.exigir`
