# Módulo migracion

> Generado desde el código con `npm run docs:generar`. No se edita a mano; el control de auditoría detecta si se desvía.

Carga de registros de Monday a revisión y su conciliación. Nunca escribe en Monday.

**Tablas que controla:** `importaciones`, `importacion_registros`, `referencias_externas`

**Escrituras acordadas en tablas de otro módulo:**

- `proyectos`: Crea el proyecto cuando una persona lo decide.

**Módulos que puede usar:** `nucleo`, `adjudicacion`

**Reglas que protege:**

- Leer un archivo no crea proyectos.
- Cada registro se resuelve por decisión explícita; no hay fusión automática.
- El espacio tributario personal se excluye.
- Se conserva la referencia de origen.

**Transacciones:** Cada carga y cada decisión se confirman por separado.

## Operaciones

| Operación | Permisos | Errores | Eventos de auditoría | Al repetir |
|---|---|---|---|---|
| [importar](#importar) | `configuracion.administrar` | `sin_permiso`, `validacion`, `conflicto` | `importacion.cargar` | La segunda vez da conflicto: se reconoce por su contenido. |
| [conciliar](#conciliar) | `configuracion.administrar` | `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio`, `conflicto` | `importacion.crear`, `importacion.vincular`, `importacion.descartar` | La segunda vez se rechaza. |

### importar

Carga un archivo CSV a revisión.

- **Entrada:** Nombre y contenido del archivo.
- **Actor:** `configuracion.administrar`
- **Precondiciones:** Tiene un formato conocido. No se cargó antes.
- **Resultado:** Cantidad de registros y de filas excluidas.
- **Errores:** `sin_permiso`, `validacion`, `conflicto`
- **Repetición:** La segunda vez da conflicto: se reconoce por su contenido.
- **Concurrencia:** La unicidad la garantiza la base.
- **Auditoría:** `importacion.cargar`

### conciliar

Resuelve un registro: crear, vincular o descartar.

- **Entrada:** Decisión y sus datos.
- **Actor:** `configuracion.administrar`
- **Precondiciones:** Está pendiente. El código está libre, si se crea.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio`, `conflicto`
- **Repetición:** La segunda vez se rechaza.
- **Concurrencia:** Bloquea el registro.
- **Auditoría:** `importacion.crear`, `importacion.vincular`, `importacion.descartar`
