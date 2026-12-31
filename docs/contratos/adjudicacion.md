# Módulo adjudicacion

> Generado desde el código con `npm run docs:generar`. No se edita a mano; el control de auditoría detecta si se desvía.

El nacimiento de un proyecto. Es el único lugar donde un presupuesto aprobado se convierte en proyecto, plan y cuotas previstas, y donde se ingresa uno que ya estaba en marcha.

**Tablas que controla:** `correlativos`

**Escrituras acordadas en tablas de otro módulo:**

- `proyectos`: Crea el proyecto y registra la plantilla aplicada.
- `proyecto_fases`: Crea las fases de la plantilla.
- `proyecto_miembros`: Agrega al responsable al equipo.
- `tareas`: Crea las tareas de la plantilla.
- `entregables`: Crea los entregables de la plantilla.
- `cuotas`: Crea lo pactado, con neto e impuesto del presupuesto.
- `oportunidades`: La marca como ganada, mediante Comercial.
- `trabajos`: Pide evaluar alertas, mediante Trabajos.

**Módulos que puede usar:** `nucleo`, `comercial`, `trabajos`

**Reglas que protege:**

- Una oportunidad genera como máximo un proyecto.
- El código es único en la organización, comparado sin ceros ni mayúsculas.
- La suma de las cuotas es exactamente el presupuesto aprobado.
- Una plantilla solo se aplica a un proyecto sin fases.

**Transacciones:** Proyecto, plan, equipo, cuotas, oportunidad, auditoría y trabajo se confirman juntos o no queda nada.

## Operaciones

| Operación | Permisos | Errores | Eventos de auditoría | Al repetir |
|---|---|---|---|---|
| [adjudicar](#adjudicar) | `comercial.adjudicar`, `comercial.leer` | `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio`, `conflicto` | `proyecto.adjudicar`, `oportunidad.estado` | Segura. Devuelve el mismo proyecto con `yaExistia: true`, sin efectos ni auditoría nueva. |
| [crearProyecto](#crearproyecto) | `proyectos.editar` | `sin_permiso`, `validacion`, `no_encontrado`, `conflicto` | `proyecto.crear` | Con código, la segunda vez da conflicto. Sin código, crea otro proyecto con el siguiente correlativo. |
| [planificarProyecto](#planificarproyecto) | `proyectos.editar` | `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio` | `proyecto.plantilla` | La segunda vez se rechaza porque ya hay fases. |

### adjudicar

Convierte un presupuesto aprobado en proyecto, plan de trabajo y cuotas previstas.

- **Entrada:** Nombre y tipo; opcionales código, plantilla, responsable, inicio y alcance.
- **Actor:** `comercial.adjudicar`, `comercial.leer`
- **Precondiciones:** CREA cuando la oportunidad no tiene proyecto, su estado es Pre-cierre y el presupuesto está Aprobado. DEVUELVE EL EXISTENTE cuando la oportunidad ya tiene proyecto. No compara los datos recibidos ni modifica nada. RECHAZA cuando el presupuesto no está aprobado, la oportunidad no está en Pre-cierre, el código ya está en uso, o el responsable o la plantilla no pertenecen a la organización.
- **Resultado:** Proyecto, código y `yaExistia`, que distingue la creación de la repetición.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio`, `conflicto`
- **Efectos secundarios:** Reserva el correlativo si no se indicó un código. La oportunidad pasa a Ganada. Encola la evaluación de alertas.
- **Repetición:** Segura. Devuelve el mismo proyecto con `yaExistia: true`, sin efectos ni auditoría nueva.
- **Concurrencia:** Bloquea la oportunidad. Entre varias simultáneas, una crea y las demás reciben el mismo proyecto. La unicidad en la base lo respalda.
- **Auditoría:** `proyecto.adjudicar`, `oportunidad.estado`

### crearProyecto

Ingresa un proyecto que no viene de un presupuesto de SOREN.

- **Entrada:** Cliente, nombre y tipo; opcionales código, plantilla, responsable, inicio, término y alcance.
- **Actor:** `proyectos.editar`
- **Precondiciones:** El cliente, el responsable y la plantilla son de la organización. El código está libre.
- **Resultado:** Proyecto y código.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`, `conflicto`
- **Efectos secundarios:** Reserva el correlativo si no se indicó un código. No crea cuotas ni toca Comercial. Encola la evaluación de alertas.
- **Repetición:** Con código, la segunda vez da conflicto. Sin código, crea otro proyecto con el siguiente correlativo.
- **Concurrencia:** El correlativo se reserva con bloqueo y la base garantiza que el código es único.
- **Auditoría:** `proyecto.crear`

### planificarProyecto

Da un plan desde una plantilla a un proyecto que nació sin él.

- **Entrada:** Versión de plantilla e inicio.
- **Actor:** `proyectos.editar`
- **Precondiciones:** El proyecto está en desarrollo o congelado. No tiene fases.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio`
- **Efectos secundarios:** Conserva el término previsto si ya estaba acordado.
- **Repetición:** La segunda vez se rechaza porque ya hay fases.
- **Concurrencia:** Bloquea el proyecto.
- **Auditoría:** `proyecto.plantilla`
