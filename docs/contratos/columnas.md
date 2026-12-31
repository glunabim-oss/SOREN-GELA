# Módulo columnas

> Generado desde el código con `npm run docs:generar`. No se edita a mano; el control de auditoría detecta si se desvía.

Columnas que la empresa agrega a sus tableros, sus etiquetas y sus valores.

**Tablas que controla:** `columnas_propias`, `columna_opciones`, `columna_valores`

**Módulos que puede usar:** `nucleo`, `elementos`, `operaciones`

**Reglas que protege:**

- Ver o escribir un valor exige lo mismo que ver o modificar su registro.
- El tipo de una columna no cambia.
- Archivar una columna o una etiqueta conserva sus datos.
- Un número propio no puede llamarse cobrado, pagado, recibido, liquidado ni reembolsado: esos importes salen de registros reales.
- Ningún indicador ni cálculo de SOREN usa estos datos, y no se publican en el portal.

**Transacciones:** Cada operación se confirma completa con su auditoría. Las que cambian la lista de columnas de un tipo se esperan entre sí.

## Operaciones

| Operación | Permisos | Errores | Eventos de auditoría | Al repetir |
|---|---|---|---|---|
| [crear](#crear) | `tableros.columnas` | `sin_permiso`, `validacion`, `conflicto`, `no_encontrado`, `regla_negocio` | `columna.crear` | La segunda vez da conflicto: el título ya existe. |
| [actualizar](#actualizar) | `tableros.columnas` | `sin_permiso`, `validacion`, `conflicto`, `no_encontrado` | `columna.actualizar` | Repetirla deja el mismo valor y agrega un evento de auditoría. |
| [mover](#mover) | `tableros.columnas` | `sin_permiso`, `no_encontrado` | `columna.mover` | Cada vez avanza un lugar; en el extremo no hace nada. |
| [archivar](#archivar) | `tableros.columnas` | `sin_permiso`, `no_encontrado`, `conflicto`, `regla_negocio` | `columna.archivar`, `columna.restaurar` | Segura: queda igual. |
| [escribir](#escribir) | Condición | `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio` | `columna.valor` | Segura: si el valor no cambia, no escribe ni audita. |

### crear

Agrega una columna a los tableros de un tipo de registro.

- **Entrada:** Tipo de registro, título, tipo y, según el tipo, etiquetas o unidad.
- **Actor:** `tableros.columnas`. Además, poder modificar los registros de ese tipo.
- **Precondiciones:** Hay menos de 20 columnas activas en ese tipo. El título está libre.
- **Resultado:** El identificador de la columna.
- **Errores:** `sin_permiso`, `validacion`, `conflicto`, `no_encontrado`, `regla_negocio`
- **Repetición:** La segunda vez da conflicto: el título ya existe.
- **Concurrencia:** Bloquea la lista de columnas de ese tipo.
- **Auditoría:** `columna.crear`

### actualizar

Cambia título, unidad, suma o etiquetas.

- **Entrada:** Columna y sus datos. Una etiqueta que no se envía queda archivada.
- **Actor:** `tableros.columnas`. Además, poder modificar los registros de ese tipo.
- **Precondiciones:** La columna está activa.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `validacion`, `conflicto`, `no_encontrado`
- **Repetición:** Repetirla deja el mismo valor y agrega un evento de auditoría.
- **Concurrencia:** Bloquea la lista de columnas de ese tipo.
- **Auditoría:** `columna.actualizar`

### mover

Intercambia una columna con su vecina.

- **Entrada:** Columna y dirección.
- **Actor:** `tableros.columnas`. Además, poder modificar los registros de ese tipo.
- **Precondiciones:** La columna está activa.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `no_encontrado`
- **Repetición:** Cada vez avanza un lugar; en el extremo no hace nada.
- **Concurrencia:** Bloquea la lista de columnas de ese tipo.
- **Auditoría:** `columna.mover`

### archivar

Quita una columna de los tableros, o la devuelve, sin perder sus datos.

- **Entrada:** Columna y si se archiva.
- **Actor:** `tableros.columnas`. Además, poder modificar los registros de ese tipo.
- **Precondiciones:** Al devolverla, hay cupo y su título está libre.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `no_encontrado`, `conflicto`, `regla_negocio`
- **Repetición:** Segura: queda igual.
- **Concurrencia:** Bloquea la lista de columnas de ese tipo.
- **Auditoría:** `columna.archivar`, `columna.restaurar`

### escribir

Guarda o borra el valor de una columna propia en un registro.

- **Entrada:** Registro, columna y valor.
- **Actor:** El permiso de modificar ese registro, y poder verlo.
- **Precondiciones:** La columna está activa y es de ese tipo de registro. En tareas y entregables, el proyecto no está terminado ni cancelado.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio`
- **Repetición:** Segura: si el valor no cambia, no escribe ni audita.
- **Concurrencia:** Sin bloqueo: si dos personas editan el mismo campo, queda el último valor y la auditoría conserva ambos.
- **Auditoría:** `columna.valor`
