# Módulo vistas

> Generado desde el código con `npm run docs:generar`. No se edita a mano; el control de auditoría detecta si se desvía.

Maneras guardadas de mirar un tablero: filtros, orden, grupos y columnas visibles.

**Tablas que controla:** `vistas`

**Módulos que puede usar:** `nucleo`

**Reglas que protege:**

- Ver una vista exige poder ver su tablero, y nunca muestra más registros que el tablero.
- Una vista personal no existe para nadie más.
- Una vista del equipo no vuelve a ser personal: se copia o se elimina.
- No guarda registros ni importes: eliminarla no pierde datos.

**Transacciones:** Cada operación se confirma completa con su auditoría. Las de un mismo tablero se esperan entre sí.

## Operaciones

| Operación | Permisos | Errores | Eventos de auditoría | Al repetir |
|---|---|---|---|---|
| [crear](#crear) | Condición | `sin_permiso`, `validacion`, `conflicto`, `no_encontrado`, `regla_negocio` | `vista.compartir` | La segunda vez da conflicto: el nombre ya existe. |
| [actualizar](#actualizar) | Condición | `sin_permiso`, `validacion`, `conflicto`, `no_encontrado`, `regla_negocio` | `vista.compartir`, `vista.actualizar` | Segura: queda igual. |
| [guardar](#guardar) | Condición | `sin_permiso`, `validacion`, `conflicto`, `no_encontrado` | `vista.actualizar` | La segunda vez da conflicto: la versión ya avanzó. |
| [eliminar](#eliminar) | Condición | `sin_permiso`, `no_encontrado` | `vista.eliminar` | La segunda vez da no_encontrado. |

### crear

Guarda una vista nueva, personal o del equipo.

- **Entrada:** Tablero, nombre, si es del equipo y qué muestra.
- **Actor:** Poder ver el tablero. Para compartirla, además, agregar columnas y modificar sus registros. Solo personas.
- **Precondiciones:** El nombre está libre. Hay menos de 30 del mismo tipo en ese tablero.
- **Resultado:** El identificador de la vista.
- **Errores:** `sin_permiso`, `validacion`, `conflicto`, `no_encontrado`, `regla_negocio`
- **Repetición:** La segunda vez da conflicto: el nombre ya existe.
- **Concurrencia:** Bloquea las vistas de ese tablero.
- **Auditoría:** `vista.compartir`

### actualizar

Cambia el nombre o comparte una vista personal.

- **Entrada:** Vista, nombre y si es del equipo.
- **Actor:** Una vista personal, solo su autor. Una del equipo, quien puede agregar columnas y modificar los registros de ese tablero.
- **Precondiciones:** El nombre está libre.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `validacion`, `conflicto`, `no_encontrado`, `regla_negocio`
- **Repetición:** Segura: queda igual.
- **Concurrencia:** Bloquea las vistas de ese tablero.
- **Auditoría:** `vista.compartir`, `vista.actualizar`

### guardar

Cambia lo que muestra una vista.

- **Entrada:** Vista, versión que se estaba mirando y qué muestra.
- **Actor:** Una vista personal, solo su autor. Una del equipo, quien puede agregar columnas y modificar los registros de ese tablero.
- **Precondiciones:** Nadie la cambió desde esa versión.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `validacion`, `conflicto`, `no_encontrado`
- **Repetición:** La segunda vez da conflicto: la versión ya avanzó.
- **Concurrencia:** Compara la versión: de dos cambios simultáneos entra uno.
- **Auditoría:** `vista.actualizar`

### eliminar

Elimina una vista.

- **Entrada:** Vista.
- **Actor:** Una vista personal, solo su autor. Una del equipo, quien puede agregar columnas y modificar los registros de ese tablero.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `no_encontrado`
- **Repetición:** La segunda vez da no_encontrado.
- **Concurrencia:** Bloquea las vistas de ese tablero.
- **Auditoría:** `vista.eliminar`
