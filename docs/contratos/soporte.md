# Módulo soporte

> Generado desde el código con `npm run docs:generar`. No se edita a mano; el control de auditoría detecta si se desvía.

Estado de la plataforma, supervisión, alertas técnicas y paquete de diagnóstico.

**Tablas que controla:** `alertas_tecnicas`, `respaldos`, `despliegue_eventos`

**Escrituras acordadas en tablas de otro módulo:**

- `incidentes`: Los marca como atendidos y borra los antiguos.
- `procesos`: Borra los latidos antiguos.
- `trabajos`: Borra los terminados hace más de 90 días.
- `trabajo_intentos`: Se borran con su trabajo.
- `alertas`: Borra las resueltas hace más de 180 días.

**Módulos que puede usar:** `nucleo`, `consistencia`

**Reglas que protege:**

- No permite consultas SQL ni comandos.
- No modifica importes, permisos ni auditoría.
- El paquete no incluye secretos, nombres de clientes ni documentos.

**Transacciones:** Las comprobaciones solo leen. Cada evaluación de alertas se confirma completa.

## Operaciones

| Operación | Permisos | Errores | Eventos de auditoría | Al repetir |
|---|---|---|---|---|
| [atenderIncidente](#atenderincidente) | `soporte.diagnosticar` | `sin_permiso`, `validacion`, `no_encontrado` | `soporte.incidente_atendido` | La segunda vez da no_encontrado. |
| [generarPaquete](#generarpaquete) | `soporte.diagnosticar` | `sin_permiso` | `soporte.paquete` | Segura: solo lee y deja constancia. |

### atenderIncidente

Marca un incidente como atendido.

- **Entrada:** Incidente y qué se hizo.
- **Actor:** `soporte.diagnosticar`
- **Precondiciones:** Está abierto.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`
- **Efectos secundarios:** Si el fallo se repite, se abre uno nuevo.
- **Repetición:** La segunda vez da no_encontrado.
- **Concurrencia:** El resultado es el mismo en cualquier orden.
- **Auditoría:** `soporte.incidente_atendido`

### generarPaquete

Reúne el diagnóstico en un archivo saneado.

- **Entrada:** Ninguna.
- **Actor:** `soporte.diagnosticar`
- **Resultado:** Archivo JSON.
- **Errores:** `sin_permiso`
- **Repetición:** Segura: solo lee y deja constancia.
- **Concurrencia:** Solo lee.
- **Auditoría:** `soporte.paquete`
