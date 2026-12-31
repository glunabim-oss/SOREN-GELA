# Módulo direccion

> Generado desde el código con `npm run docs:generar`. No se edita a mano; el control de auditoría detecta si se desvía.

Indicadores, actividad, aprobación de propuestas y búsqueda. Lee todas las áreas y escribe solo propuestas.

**Tablas que controla:** `propuestas`

**Módulos que puede usar:** `nucleo`, `finanzas`, `operaciones`

**Reglas que protege:**

- Una propuesta se aplica con los permisos de quien la aprueba, por el mismo caso de uso de la interfaz.
- Solo una persona aprueba.
- No se suman monedas distintas.

**Transacciones:** Aprobar y aplicar se confirman juntos: si la aplicación falla, la propuesta sigue pendiente.

## Operaciones

| Operación | Permisos | Errores | Eventos de auditoría | Al repetir |
|---|---|---|---|---|
| [crearPropuesta](#crearpropuesta) | `propuestas.crear` | `sin_permiso`, `validacion`, `no_encontrado` | `propuesta.crear` | Repetirla crea otro registro. La API lo evita con Idempotency-Key; la interfaz desactiva el botón mientras envía. |
| [resolverPropuesta](#resolverpropuesta) | `direccion.aprobar` | `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio` | `propuesta.aprobar`, `propuesta.rechazar` | La segunda vez se rechaza. |

### crearPropuesta

Propone un cambio para que lo decida una persona.

- **Entrada:** Tipo, datos y justificación.
- **Actor:** `propuestas.crear`. Además, ver el registro afectado. Las de cuotas exigen ver Finanzas.
- **Precondiciones:** El tipo está admitido. El registro existe y es visible.
- **Resultado:** La propuesta pendiente.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`
- **Repetición:** Repetirla crea otro registro. La API lo evita con Idempotency-Key; la interfaz desactiva el botón mientras envía.
- **Concurrencia:** No modifica el registro afectado.
- **Auditoría:** `propuesta.crear`

### resolverPropuesta

Aprueba y aplica, o rechaza, una propuesta.

- **Entrada:** Decisión y comentario.
- **Actor:** `direccion.aprobar`. Además, el permiso de la operación propuesta. Solo personas.
- **Precondiciones:** Está pendiente.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio`
- **Efectos secundarios:** Los de la operación propuesta.
- **Repetición:** La segunda vez se rechaza.
- **Concurrencia:** Bloquea la propuesta: se aplica una sola vez.
- **Auditoría:** `propuesta.aprobar`, `propuesta.rechazar`
