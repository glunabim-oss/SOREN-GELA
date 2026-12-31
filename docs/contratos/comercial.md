# Módulo comercial

> Generado desde el código con `npm run docs:generar`. No se edita a mano; el control de auditoría detecta si se desvía.

Relación con el cliente hasta que acepta un presupuesto: cartera, oportunidades, seguimiento y presupuestos con sus versiones.

**Tablas que controla:** `clientes`, `contactos`, `oportunidades`, `seguimientos`, `presupuestos`, `presupuesto_hitos`

**Módulos que puede usar:** `nucleo`

**Reglas que protege:**

- Un RUT identifica a un solo cliente de la organización.
- Solo hay un borrador y un presupuesto aprobado por oportunidad.
- Un presupuesto aprobado no cambia de importes; la base también lo impide.
- Las cuotas propuestas suman exactamente 100 %.
- Una oportunidad solo se gana adjudicando; perderla exige motivo.

**Transacciones:** Cada operación confirma el registro, el movimiento de la oportunidad y su auditoría juntos.

## Operaciones

| Operación | Permisos | Errores | Eventos de auditoría | Al repetir |
|---|---|---|---|---|
| [crearCliente](#crearcliente) | `comercial.editar` | `sin_permiso`, `validacion`, `conflicto` | `cliente.crear` | Repetirla crea otro registro. La API lo evita con Idempotency-Key; la interfaz desactiva el botón mientras envía. Con RUT, la segunda da conflicto. |
| [actualizarCliente](#actualizarcliente) | `comercial.editar`, `comercial.leer` | `sin_permiso`, `validacion`, `no_encontrado`, `conflicto` | `cliente.actualizar` | Repetirla deja el mismo valor y agrega un evento de auditoría. |
| [crearContacto](#crearcontacto) | `comercial.editar`, `comercial.leer` | `sin_permiso`, `validacion`, `no_encontrado` | `contacto.crear` | Repetirla crea otro registro. La API lo evita con Idempotency-Key; la interfaz desactiva el botón mientras envía. |
| [crearOportunidad](#crearoportunidad) | `comercial.editar`, `comercial.leer` | `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio` | `oportunidad.crear` | Repetirla crea otro registro. La API lo evita con Idempotency-Key; la interfaz desactiva el botón mientras envía. |
| [actualizarOportunidad](#actualizaroportunidad) | `comercial.editar`, `comercial.leer` | `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio` | `oportunidad.actualizar` | Repetirla deja el mismo valor y agrega un evento de auditoría. |
| [cambiarEstadoOportunidad](#cambiarestadooportunidad) | `comercial.editar`, `comercial.leer` | `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio`, `transicion_invalida` | `oportunidad.estado` | La segunda vez da transicion_invalida. |
| [registrarSeguimiento](#registrarseguimiento) | `comercial.editar`, `comercial.leer` | `sin_permiso`, `validacion`, `no_encontrado` | `oportunidad.seguimiento` | Repetirla crea otro registro. La API lo evita con Idempotency-Key; la interfaz desactiva el botón mientras envía. |
| [crearPresupuesto](#crearpresupuesto) | `comercial.editar`, `comercial.leer` | `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio`, `numero_invalido`, `decimales_invalidos` | `presupuesto.crear`, `oportunidad.estado` | La segunda vez se rechaza porque ya hay un borrador. |
| [actualizarPresupuesto](#actualizarpresupuesto) | `comercial.editar`, `comercial.leer` | `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio`, `numero_invalido`, `decimales_invalidos` | `presupuesto.actualizar` | Repetirla deja el mismo valor y agrega un evento de auditoría. |
| [enviarPresupuesto](#enviarpresupuesto) | `comercial.editar`, `comercial.leer` | `sin_permiso`, `no_encontrado`, `transicion_invalida` | `presupuesto.enviar`, `oportunidad.estado` | La segunda vez da transicion_invalida. |
| [rechazarPresupuesto](#rechazarpresupuesto) | `comercial.editar`, `comercial.leer` | `sin_permiso`, `validacion`, `no_encontrado`, `transicion_invalida` | `presupuesto.rechazar` | La segunda vez da transicion_invalida. |
| [aprobarPresupuesto](#aprobarpresupuesto) | `comercial.aprobar`, `comercial.leer` | `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio`, `transicion_invalida`, `presupuesto_vencido` | `presupuesto.aprobar`, `oportunidad.estado` | La segunda vez da transicion_invalida. |

### crearCliente

Agrega un cliente a la cartera.

- **Entrada:** Nombre; opcionales razón social, RUT, giro, dirección, notas y estado.
- **Actor:** `comercial.editar`
- **Precondiciones:** El RUT no pertenece a otro cliente.
- **Resultado:** El cliente creado.
- **Errores:** `sin_permiso`, `validacion`, `conflicto`
- **Repetición:** Repetirla crea otro registro. La API lo evita con Idempotency-Key; la interfaz desactiva el botón mientras envía. Con RUT, la segunda da conflicto.
- **Concurrencia:** La unicidad del RUT la garantiza la base.
- **Auditoría:** `cliente.crear`

### actualizarCliente

Modifica todos los datos de un cliente o solo los campos recibidos.

- **Entrada:** Los campos del cliente.
- **Actor:** `comercial.editar`, `comercial.leer`
- **Precondiciones:** El cliente existe en la organización.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`, `conflicto`
- **Repetición:** Repetirla deja el mismo valor y agrega un evento de auditoría.
- **Concurrencia:** Sin bloqueo: si dos personas editan el mismo campo, queda el último valor y la auditoría conserva ambos.
- **Auditoría:** `cliente.actualizar`

### crearContacto

Agrega una persona de contacto.

- **Entrada:** Cliente, nombre y datos opcionales.
- **Actor:** `comercial.editar`, `comercial.leer`
- **Precondiciones:** El cliente existe en la organización.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`
- **Repetición:** Repetirla crea otro registro. La API lo evita con Idempotency-Key; la interfaz desactiva el botón mientras envía.
- **Concurrencia:** No compite con otras operaciones.
- **Auditoría:** `contacto.crear`

### crearOportunidad

Abre una oportunidad o licitación.

- **Entrada:** Cliente, nombre, tipo, responsable, origen, alcance y cierre estimado.
- **Actor:** `comercial.editar`, `comercial.leer`
- **Precondiciones:** El cliente no está bloqueado. El responsable está activo en la organización.
- **Resultado:** La oportunidad, en estado Nueva.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio`
- **Repetición:** Repetirla crea otro registro. La API lo evita con Idempotency-Key; la interfaz desactiva el botón mientras envía.
- **Concurrencia:** No compite con otras operaciones.
- **Auditoría:** `oportunidad.crear`

### actualizarOportunidad

Modifica los datos de una oportunidad que no se ha ganado.

- **Entrada:** Los campos de la oportunidad, salvo el cliente.
- **Actor:** `comercial.editar`, `comercial.leer`
- **Precondiciones:** No está ganada.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio`
- **Repetición:** Repetirla deja el mismo valor y agrega un evento de auditoría.
- **Concurrencia:** Sin bloqueo: si dos personas editan el mismo campo, queda el último valor y la auditoría conserva ambos.
- **Auditoría:** `oportunidad.actualizar`

### cambiarEstadoOportunidad

Mueve la oportunidad en el proceso comercial.

- **Entrada:** Estado; motivo si se pierde.
- **Actor:** `comercial.editar`, `comercial.leer`
- **Precondiciones:** La transición está permitida. No es Ganada: eso ocurre al adjudicar.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio`, `transicion_invalida`
- **Repetición:** La segunda vez da transicion_invalida.
- **Concurrencia:** Bloquea la oportunidad.
- **Auditoría:** `oportunidad.estado`

### registrarSeguimiento

Anota un contacto con el cliente y la próxima acción.

- **Entrada:** Oportunidad, detalle, próxima acción y fecha.
- **Actor:** `comercial.editar`, `comercial.leer`
- **Precondiciones:** La oportunidad existe en la organización.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`
- **Repetición:** Repetirla crea otro registro. La API lo evita con Idempotency-Key; la interfaz desactiva el botón mientras envía.
- **Concurrencia:** No compite con otras operaciones.
- **Auditoría:** `oportunidad.seguimiento`

### crearPresupuesto

Crea la versión siguiente del presupuesto como borrador.

- **Entrada:** Moneda, neto, tasa de impuesto, vigencia, condiciones y cuotas en porcentaje.
- **Actor:** `comercial.editar`, `comercial.leer`
- **Precondiciones:** La oportunidad está abierta. No hay otro borrador ni un presupuesto aprobado. Las cuotas suman 100 %.
- **Resultado:** El presupuesto con impuesto y total calculados.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio`, `numero_invalido`, `decimales_invalidos`
- **Efectos secundarios:** Una oportunidad Nueva pasa a En estudio.
- **Repetición:** La segunda vez se rechaza porque ya hay un borrador.
- **Concurrencia:** Bloquea la oportunidad: las versiones no se repiten.
- **Auditoría:** `presupuesto.crear`, `oportunidad.estado`

### actualizarPresupuesto

Modifica un borrador y recalcula sus importes.

- **Entrada:** La misma de la creación.
- **Actor:** `comercial.editar`, `comercial.leer`
- **Precondiciones:** Está en Borrador.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio`, `numero_invalido`, `decimales_invalidos`
- **Efectos secundarios:** Reemplaza las cuotas propuestas.
- **Repetición:** Repetirla deja el mismo valor y agrega un evento de auditoría.
- **Concurrencia:** Bloquea el presupuesto.
- **Auditoría:** `presupuesto.actualizar`

### enviarPresupuesto

Marca el presupuesto como enviado al cliente. No envía correos.

- **Entrada:** Presupuesto.
- **Actor:** `comercial.editar`, `comercial.leer`
- **Precondiciones:** Está en Borrador.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `no_encontrado`, `transicion_invalida`
- **Efectos secundarios:** El enviado anterior queda Reemplazado. La oportunidad pasa a Propuesta enviada si aún no llegaba ahí.
- **Repetición:** La segunda vez da transicion_invalida.
- **Concurrencia:** Bloquea la oportunidad y el presupuesto: las decisiones simultáneas se resuelven una después de la otra.
- **Auditoría:** `presupuesto.enviar`, `oportunidad.estado`

### rechazarPresupuesto

Registra que el cliente rechazó el presupuesto.

- **Entrada:** Motivo.
- **Actor:** `comercial.editar`, `comercial.leer`
- **Precondiciones:** La transición está permitida.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`, `transicion_invalida`
- **Repetición:** La segunda vez da transicion_invalida.
- **Concurrencia:** Bloquea el presupuesto.
- **Auditoría:** `presupuesto.rechazar`

### aprobarPresupuesto

Registra la aceptación del cliente con su documento. Los importes quedan fijos.

- **Entrada:** Versión del documento aceptado; confirmación si está vencido.
- **Actor:** `comercial.aprobar`, `comercial.leer`
- **Precondiciones:** Está en Enviado. La oportunidad está abierta. El documento pertenece a esa oportunidad.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio`, `transicion_invalida`, `presupuesto_vencido`
- **Efectos secundarios:** La oportunidad pasa a Pre-cierre.
- **Repetición:** La segunda vez da transicion_invalida.
- **Concurrencia:** Bloquea la oportunidad y el presupuesto: las decisiones simultáneas se resuelven una después de la otra. La base admite un solo aprobado por oportunidad.
- **Auditoría:** `presupuesto.aprobar`, `oportunidad.estado`
