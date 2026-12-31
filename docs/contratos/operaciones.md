# Módulo operaciones

> Generado desde el código con `npm run docs:generar`. No se edita a mano; el control de auditoría detecta si se desvía.

El proyecto y su plan: estado, fases, tareas, hitos, entregables, equipo y plantillas.

**Tablas que controla:** `proyectos`, `proyecto_miembros`, `proyecto_fases`, `tareas`, `tarea_dependencias`, `hitos`, `entregables`, `entregable_revisiones`, `plantillas`, `plantilla_versiones`

**Módulos que puede usar:** `nucleo`

**Reglas que protege:**

- Hay una sola fila por proyecto; todas las áreas leen esa.
- El plan de un proyecto terminado o cancelado no cambia, tampoco si el cierre ocurre en ese instante.
- Un proyecto no termina con tareas abiertas.
- Las dependencias no forman ciclos.
- Una versión de plantilla publicada no cambia.

**Transacciones:** Todo cambio del plan bloquea primero el proyecto y después su contenido, siempre en ese orden.

## Operaciones

| Operación | Permisos | Errores | Eventos de auditoría | Al repetir |
|---|---|---|---|---|
| [actualizarProyecto](#actualizarproyecto) | `proyectos.editar` | `sin_permiso`, `validacion`, `no_encontrado` | `proyecto.actualizar` | Repetirla deja el mismo valor y agrega un evento de auditoría. |
| [cambiarEstadoProyecto](#cambiarestadoproyecto) | `proyectos.editar` | `sin_permiso`, `validacion`, `no_encontrado`, `transicion_invalida`, `tareas_abiertas` | `proyecto.estado` | La segunda vez da transicion_invalida. |
| [cambiarFase](#cambiarfase) | `proyectos.editar` | `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio` | `proyecto.fase` | Repetirla deja el mismo valor y agrega un evento de auditoría. |
| [modificarEquipo](#modificarequipo) | `proyectos.editar` | `sin_permiso`, `validacion`, `no_encontrado` | `equipo.agregar`, `equipo.quitar` | Segura: el equipo queda igual. |
| [crearTarea](#creartarea) | `tareas.editar` | `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio` | `tarea.crear` | Repetirla crea otro registro. La API lo evita con Idempotency-Key; la interfaz desactiva el botón mientras envía. |
| [actualizarTarea](#actualizartarea) | `tareas.editar` | `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio` | `tarea.actualizar` | Repetirla deja el mismo valor y agrega un evento de auditoría. |
| [cambiarEstadoTarea](#cambiarestadotarea) | `tareas.editar` | `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio`, `transicion_invalida`, `dependencia_pendiente`, `subtareas_abiertas` | `tarea.estado` | La segunda vez da transicion_invalida. |
| [crearFase](#crearfase) | `proyectos.editar` | `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio` | `fase.crear` | Repetirla crea otro registro. La API lo evita con Idempotency-Key; la interfaz desactiva el botón mientras envía. |
| [crearHito](#crearhito) | `proyectos.editar` | `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio` | `hito.crear` | Repetirla crea otro registro. La API lo evita con Idempotency-Key; la interfaz desactiva el botón mientras envía. |
| [alternarHito](#alternarhito) | `proyectos.editar` | `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio` | `hito.estado` | La segunda vez lo devuelve a su situación anterior. |
| [crearEntregable](#crearentregable) | `proyectos.editar` | `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio` | `entregable.crear` | Repetirla crea otro registro. La API lo evita con Idempotency-Key; la interfaz desactiva el botón mientras envía. |
| [actualizarEntregable](#actualizarentregable) | `proyectos.editar` | `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio` | `entregable.actualizar` | Repetirla deja el mismo valor y agrega un evento de auditoría. |
| [revisarEntregable](#revisarentregable) | `proyectos.editar` | `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio`, `transicion_invalida` | `entregable.revisar` | La segunda vez da transicion_invalida. |
| [guardarPlantilla](#guardarplantilla) | `proyectos.editar` | `sin_permiso`, `validacion` | `plantilla.version` | Cada vez publica una versión nueva; las anteriores no cambian. |

### actualizarProyecto

Modifica nombre, prioridad, responsable, alcance o fechas.

- **Entrada:** Los campos del proyecto.
- **Actor:** `proyectos.editar`
- **Precondiciones:** El término no es anterior al inicio.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`
- **Efectos secundarios:** El responsable nuevo entra al equipo.
- **Repetición:** Repetirla deja el mismo valor y agrega un evento de auditoría.
- **Concurrencia:** Sin bloqueo: si dos personas editan el mismo campo, queda el último valor y la auditoría conserva ambos.
- **Auditoría:** `proyecto.actualizar`

### cambiarEstadoProyecto

Congela, termina, cancela o reabre un proyecto.

- **Entrada:** Estado y motivo.
- **Actor:** `proyectos.editar`
- **Precondiciones:** La transición está permitida. Para terminar, no quedan tareas abiertas.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`, `transicion_invalida`, `tareas_abiertas`
- **Repetición:** La segunda vez da transicion_invalida.
- **Concurrencia:** Bloquea el proyecto en exclusiva: espera a los cambios del plan en curso y los cuenta.
- **Auditoría:** `proyecto.estado`

### cambiarFase

Indica en qué fase técnica está el proyecto.

- **Entrada:** Fase.
- **Actor:** `proyectos.editar`
- **Precondiciones:** El proyecto no está terminado ni cancelado. La fase es del proyecto.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio`
- **Repetición:** Repetirla deja el mismo valor y agrega un evento de auditoría.
- **Concurrencia:** Bloquea el estado del proyecto hasta confirmar: el cierre y este cambio nunca se cruzan.
- **Auditoría:** `proyecto.fase`

### modificarEquipo

Agrega o quita a una persona del equipo. Define quién ve el proyecto.

- **Entrada:** Persona, función y si se quita.
- **Actor:** `proyectos.editar`
- **Precondiciones:** La persona está activa en la organización.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`
- **Repetición:** Segura: el equipo queda igual.
- **Concurrencia:** Una fila por persona y proyecto.
- **Auditoría:** `equipo.agregar`, `equipo.quitar`

### crearTarea

Crea una tarea o subtarea, de un proyecto o general.

- **Entrada:** Título; opcionales proyecto, fase, tarea principal, responsable, fechas, prioridad y dependencias.
- **Actor:** `tareas.editar`. Ver el proyecto. Las generales: Dirección, o la propia persona para sí misma.
- **Precondiciones:** El proyecto no está terminado ni cancelado. Fase, principal y dependencias son del mismo proyecto.
- **Resultado:** La tarea.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio`
- **Repetición:** Repetirla crea otro registro. La API lo evita con Idempotency-Key; la interfaz desactiva el botón mientras envía.
- **Concurrencia:** Bloquea el estado del proyecto hasta confirmar: el cierre y este cambio nunca se cruzan.
- **Auditoría:** `tarea.crear`

### actualizarTarea

Modifica todos los datos de una tarea o solo los recibidos.

- **Entrada:** Los campos de la tarea, salvo proyecto y principal.
- **Actor:** `tareas.editar`. El mismo de crearla.
- **Precondiciones:** El proyecto no está terminado ni cancelado. Las dependencias no forman un ciclo.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio`
- **Repetición:** Repetirla deja el mismo valor y agrega un evento de auditoría.
- **Concurrencia:** Bloquea el estado del proyecto hasta confirmar: el cierre y este cambio nunca se cruzan.
- **Auditoría:** `tarea.actualizar`

### cambiarEstadoTarea

Avanza, bloquea, completa o cancela una tarea.

- **Entrada:** Estado.
- **Actor:** `tareas.editar`. El mismo de crearla.
- **Precondiciones:** El proyecto no está terminado ni cancelado. La transición está permitida. Sus dependencias terminaron. Para completarla, no quedan subtareas abiertas.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio`, `transicion_invalida`, `dependencia_pendiente`, `subtareas_abiertas`
- **Repetición:** La segunda vez da transicion_invalida.
- **Concurrencia:** Bloquea el estado del proyecto hasta confirmar: el cierre y este cambio nunca se cruzan. Después bloquea la tarea.
- **Auditoría:** `tarea.estado`

### crearFase

Agrega una fase al final del plan.

- **Entrada:** Nombre.
- **Actor:** `proyectos.editar`
- **Precondiciones:** El proyecto no está terminado ni cancelado.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio`
- **Repetición:** Repetirla crea otro registro. La API lo evita con Idempotency-Key; la interfaz desactiva el botón mientras envía.
- **Concurrencia:** Bloquea el estado del proyecto hasta confirmar: el cierre y este cambio nunca se cruzan.
- **Auditoría:** `fase.crear`

### crearHito

Agrega un hito con fecha.

- **Entrada:** Nombre y fecha.
- **Actor:** `proyectos.editar`
- **Precondiciones:** El proyecto no está terminado ni cancelado.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio`
- **Repetición:** Repetirla crea otro registro. La API lo evita con Idempotency-Key; la interfaz desactiva el botón mientras envía.
- **Concurrencia:** Bloquea el estado del proyecto hasta confirmar: el cierre y este cambio nunca se cruzan.
- **Auditoría:** `hito.crear`

### alternarHito

Marca un hito como cumplido o lo reabre.

- **Entrada:** Hito.
- **Actor:** `proyectos.editar`
- **Precondiciones:** El proyecto no está terminado ni cancelado.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio`
- **Repetición:** La segunda vez lo devuelve a su situación anterior.
- **Concurrencia:** Bloquea el estado del proyecto hasta confirmar: el cierre y este cambio nunca se cruzan. Después bloquea el hito.
- **Auditoría:** `hito.estado`

### crearEntregable

Agrega un entregable.

- **Entrada:** Nombre y vencimiento.
- **Actor:** `proyectos.editar`
- **Precondiciones:** El proyecto no está terminado ni cancelado.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio`
- **Repetición:** Repetirla crea otro registro. La API lo evita con Idempotency-Key; la interfaz desactiva el botón mientras envía.
- **Concurrencia:** Bloquea el estado del proyecto hasta confirmar: el cierre y este cambio nunca se cruzan.
- **Auditoría:** `entregable.crear`

### actualizarEntregable

Modifica el nombre o el vencimiento.

- **Entrada:** Nombre o vencimiento.
- **Actor:** `proyectos.editar`
- **Precondiciones:** El proyecto no está terminado ni cancelado.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio`
- **Repetición:** Repetirla deja el mismo valor y agrega un evento de auditoría.
- **Concurrencia:** Bloquea el estado del proyecto hasta confirmar: el cierre y este cambio nunca se cruzan.
- **Auditoría:** `entregable.actualizar`

### revisarEntregable

Cambia el estado de un entregable y guarda la revisión numerada.

- **Entrada:** Estado, observaciones y documento.
- **Actor:** `proyectos.editar`
- **Precondiciones:** El proyecto no está terminado ni cancelado. La transición está permitida. Observar exige describir qué corregir. El documento es del proyecto y no es financiero.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio`, `transicion_invalida`
- **Repetición:** La segunda vez da transicion_invalida.
- **Concurrencia:** Bloquea el estado del proyecto hasta confirmar: el cierre y este cambio nunca se cruzan. Después bloquea el entregable: las revisiones no se repiten.
- **Auditoría:** `entregable.revisar`

### guardarPlantilla

Publica una plantilla o su versión siguiente.

- **Entrada:** Nombre, descripción, notas, fases y tareas.
- **Actor:** `proyectos.editar`
- **Precondiciones:** Tiene al menos una fase.
- **Resultado:** La versión publicada.
- **Errores:** `sin_permiso`, `validacion`
- **Repetición:** Cada vez publica una versión nueva; las anteriores no cambian.
- **Concurrencia:** Bloquea la plantilla: las versiones no se repiten.
- **Auditoría:** `plantilla.version`
