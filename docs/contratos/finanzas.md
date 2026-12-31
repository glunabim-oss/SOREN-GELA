# Módulo finanzas

> Generado desde el código con `npm run docs:generar`. No se edita a mano; el control de auditoría detecta si se desvía.

Dinero pactado, recibido, repartido y gastado. Ninguna otra parte de SOREN calcula ni guarda importes financieros.

**Tablas que controla:** `cuotas`, `cobros`, `cobro_aplicaciones`, `participantes`, `acuerdos`, `acuerdo_partes`, `liquidaciones`, `liquidacion_partes`, `liquidacion_pagos`, `gastos`

**Módulos que puede usar:** `nucleo`

**Reglas que protege:**

- Lo pactado, lo cobrado, lo que corresponde y lo liquidado son datos distintos; ninguno se escribe en lugar de otro.
- Un cobro no supera el saldo de la cuota ni tiene fecha futura.
- Un cobro se anula con motivo; no se edita ni se borra.
- El neto de los cobros parciales de una cuota suma exactamente su neto pactado, en cualquier orden.
- El reparto usa el acuerdo vigente en la fecha del cobro y suma el neto distribuido.
- La caja se deriva por parte aplicada: cada proyecto recibe solo lo suyo.

**Transacciones:** Cada cobro, distribución o pago confirma todos sus registros y su auditoría juntos.

## Operaciones

| Operación | Permisos | Errores | Eventos de auditoría | Al repetir |
|---|---|---|---|---|
| [crearCuota](#crearcuota) | `finanzas.editar` | `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio`, `numero_invalido`, `decimales_invalidos` | `cuota.crear` | Repetirla crea otro registro. La API lo evita con Idempotency-Key; la interfaz desactiva el botón mientras envía. |
| [reprogramarCuota](#reprogramarcuota) | `finanzas.editar`, `finanzas.leer` | `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio` | `cuota.reprogramar` | Repetirla deja el mismo valor y agrega un evento de auditoría. |
| [registrarCobro](#registrarcobro) | `finanzas.editar`, `finanzas.leer` | `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio`, `conflicto`, `conversion_no_disponible`, `numero_invalido`, `decimales_invalidos` | `cobro.registrar` | La segunda con el mismo cliente, origen y referencia da conflicto. |
| [vincularRespaldo](#vincularrespaldo) | `finanzas.editar` | `sin_permiso`, `validacion`, `no_encontrado` | `cobro.respaldar` | Repetirla deja el mismo valor y agrega un evento de auditoría. |
| [anularCobro](#anularcobro) | `finanzas.editar` | `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio`, `cobro_distribuido` | `cobro.anular` | La segunda vez se rechaza. |
| [crearParticipante](#crearparticipante) | `finanzas.editar` | `sin_permiso`, `validacion`, `conflicto` | `participante.crear` | La segunda vez da conflicto. |
| [crearAcuerdo](#crearacuerdo) | `finanzas.editar`, `finanzas.leer` | `sin_permiso`, `validacion`, `no_encontrado`, `numero_invalido` | `acuerdo.crear` | La segunda vez da validacion: esa vigencia ya existe. |
| [distribuirCobro](#distribuircobro) | `finanzas.editar` | `sin_permiso`, `no_encontrado`, `regla_negocio`, `sin_acuerdo`, `porcentajes_incompletos` | `liquidacion.crear` | Segura. Devuelve la misma liquidación con `yaExistia: true`. |
| [pagarParticipante](#pagarparticipante) | `finanzas.liquidar` | `sin_permiso`, `validacion`, `no_encontrado`, `conflicto`, `numero_invalido`, `decimales_invalidos` | `liquidacion.pagar` | La segunda con la misma referencia da conflicto. |
| [crearGasto](#creargasto) | `finanzas.editar`, `finanzas.leer` | `sin_permiso`, `validacion`, `no_encontrado`, `numero_invalido`, `decimales_invalidos` | `gasto.crear` | Repetirla crea otro registro. La API lo evita con Idempotency-Key; la interfaz desactiva el botón mientras envía. |
| [actualizarGasto](#actualizargasto) | `finanzas.editar` | `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio` | `gasto.actualizar` | Repetirla deja el mismo valor y agrega un evento de auditoría. |
| [cambiarEstadoGasto](#cambiarestadogasto) | `finanzas.editar` | `sin_permiso`, `validacion`, `no_encontrado`, `transicion_invalida` | `gasto.estado` | La segunda vez da transicion_invalida. |

### crearCuota

Agrega una cuota pactada fuera de un presupuesto.

- **Entrada:** Proyecto, descripción, moneda, neto, impuesto y fecha prevista.
- **Actor:** `finanzas.editar`. Además, poder ver el proyecto.
- **Precondiciones:** El proyecto no está cancelado.
- **Resultado:** La cuota y su número.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio`, `numero_invalido`, `decimales_invalidos`
- **Efectos secundarios:** Es lo pactado: no entra en caja.
- **Repetición:** Repetirla crea otro registro. La API lo evita con Idempotency-Key; la interfaz desactiva el botón mientras envía.
- **Concurrencia:** Bloquea el proyecto: dos cuotas simultáneas reciben números distintos.
- **Auditoría:** `cuota.crear`

### reprogramarCuota

Cambia la fecha prevista de una cuota.

- **Entrada:** Fecha y motivo.
- **Actor:** `finanzas.editar`, `finanzas.leer`
- **Precondiciones:** No está cobrada ni anulada.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio`
- **Repetición:** Repetirla deja el mismo valor y agrega un evento de auditoría.
- **Concurrencia:** Bloquea la cuota: no se cruza con un cobro.
- **Auditoría:** `cuota.reprogramar`

### registrarCobro

Registra dinero recibido y lo aplica a una o más cuotas del mismo cliente.

- **Entrada:** Fecha, moneda, origen, referencia y parte aplicada a cada cuota; valor, fecha y fuente de la UF si corresponde.
- **Actor:** `finanzas.editar`, `finanzas.leer`
- **Precondiciones:** La fecha no es futura. Las cuotas están vigentes y son de un mismo cliente. Ninguna parte supera el saldo.
- **Resultado:** El cobro registrado.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio`, `conflicto`, `conversion_no_disponible`, `numero_invalido`, `decimales_invalidos`
- **Repetición:** La segunda con el mismo cliente, origen y referencia da conflicto.
- **Concurrencia:** Bloquea las cuotas en orden fijo: dos cobros simultáneos no superan el saldo ni se bloquean entre sí.
- **Auditoría:** `cobro.registrar`

### vincularRespaldo

Asocia el comprobante a un cobro.

- **Entrada:** Cobro y documento financiero.
- **Actor:** `finanzas.editar`
- **Precondiciones:** El documento es de ámbito financiero y de la organización.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`
- **Repetición:** Repetirla deja el mismo valor y agrega un evento de auditoría.
- **Concurrencia:** Queda el último respaldo vinculado.
- **Auditoría:** `cobro.respaldar`

### anularCobro

Deja sin efecto un cobro mal registrado y devuelve el saldo a sus cuotas.

- **Entrada:** Motivo.
- **Actor:** `finanzas.editar`
- **Precondiciones:** No está anulado. Ninguna de sus partes se distribuyó.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio`, `cobro_distribuido`
- **Efectos secundarios:** La anulación queda en la actividad de cada proyecto que pagaba.
- **Repetición:** La segunda vez se rechaza.
- **Concurrencia:** Bloquea el cobro: no se cruza con su distribución.
- **Auditoría:** `cobro.anular`

### crearParticipante

Agrega a una persona o empresa que puede recibir reparto o reembolsos.

- **Entrada:** Nombre y tipo.
- **Actor:** `finanzas.editar`
- **Precondiciones:** El nombre no está en uso.
- **Resultado:** El participante.
- **Errores:** `sin_permiso`, `validacion`, `conflicto`
- **Repetición:** La segunda vez da conflicto.
- **Concurrencia:** La unicidad la garantiza la base.
- **Auditoría:** `participante.crear`

### crearAcuerdo

Define una versión nueva del reparto de un proyecto.

- **Entrada:** Inicio de vigencia, notas y porcentajes.
- **Actor:** `finanzas.editar`, `finanzas.leer`
- **Precondiciones:** Los porcentajes suman exactamente 100 %. Comienza después de la versión anterior.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`, `numero_invalido`
- **Repetición:** La segunda vez da validacion: esa vigencia ya existe.
- **Concurrencia:** Bloquea el proyecto.
- **Auditoría:** `acuerdo.crear`

### distribuirCobro

Calcula cuánto corresponde a cada participante por una parte cobrada.

- **Entrada:** Parte del cobro aplicada a una cuota.
- **Actor:** `finanzas.editar`
- **Precondiciones:** El cobro no está anulado. Hay un acuerdo vigente en la fecha del cobro.
- **Resultado:** Liquidación y `yaExistia`.
- **Errores:** `sin_permiso`, `no_encontrado`, `regla_negocio`, `sin_acuerdo`, `porcentajes_incompletos`
- **Repetición:** Segura. Devuelve la misma liquidación con `yaExistia: true`.
- **Concurrencia:** Bloquea el cobro y la cuota: las partes simultáneas se calculan una tras otra sobre lo acumulado.
- **Auditoría:** `liquidacion.crear`

### pagarParticipante

Registra un pago efectivamente hecho a un participante.

- **Entrada:** Fecha, monto y referencia.
- **Actor:** `finanzas.liquidar`
- **Precondiciones:** No supera lo que falta por liquidar. La fecha no es futura.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`, `conflicto`, `numero_invalido`, `decimales_invalidos`
- **Repetición:** La segunda con la misma referencia da conflicto.
- **Concurrencia:** Bloquea la parte del participante.
- **Auditoría:** `liquidacion.pagar`

### crearGasto

Registra un gasto de proyecto, fijo o una rendición.

- **Entrada:** Tipo, concepto, proyecto o participante, moneda, monto y fechas.
- **Actor:** `finanzas.editar`, `finanzas.leer`
- **Precondiciones:** Un gasto de proyecto indica el proyecto; una rendición, a quién se reembolsa.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`, `numero_invalido`, `decimales_invalidos`
- **Repetición:** Repetirla crea otro registro. La API lo evita con Idempotency-Key; la interfaz desactiva el botón mientras envía.
- **Concurrencia:** No compite con otras operaciones.
- **Auditoría:** `gasto.crear`

### actualizarGasto

Corrige el concepto o el vencimiento. El importe no se corrige.

- **Entrada:** Concepto o vencimiento.
- **Actor:** `finanzas.editar`
- **Precondiciones:** No está pagado ni rechazado.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio`
- **Repetición:** Repetirla deja el mismo valor y agrega un evento de auditoría.
- **Concurrencia:** Bloquea el gasto.
- **Auditoría:** `gasto.actualizar`

### cambiarEstadoGasto

Aprueba, rechaza o registra el pago de un gasto.

- **Entrada:** Estado; fecha y comprobante si se paga.
- **Actor:** `finanzas.editar`
- **Precondiciones:** La transición está permitida.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`, `transicion_invalida`
- **Efectos secundarios:** Al pagarlo aparece en la caja.
- **Repetición:** La segunda vez da transicion_invalida.
- **Concurrencia:** Bloquea el gasto.
- **Auditoría:** `gasto.estado`
