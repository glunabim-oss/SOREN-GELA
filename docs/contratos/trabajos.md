# Módulo trabajos

> Generado desde el código con `npm run docs:generar`. No se edita a mano; el control de auditoría detecta si se desvía.

Cola de trabajos en segundo plano y alertas de negocio.

**Tablas que controla:** `trabajos`, `trabajo_intentos`, `alertas`

**Módulos que puede usar:** `nucleo`, `identidad`, `incidentes`, `soporte`

**Reglas que protege:**

- Una clave de idempotencia se ejecuta una sola vez.
- El efecto y el término del trabajo se confirman juntos.
- Los reintentos automáticos se espacian y tienen máximo; al agotarse, decide una persona.
- Un trabajo se devuelve a la cola a mano hasta 3 veces.
- Ningún trabajo registra cobros ni pagos.

**Transacciones:** Tomar un trabajo y ejecutarlo son transacciones distintas: si el proceso muere, el efecto se deshace y otro lo retoma al vencer el bloqueo.

## Operaciones

| Operación | Permisos | Errores | Eventos de auditoría | Al repetir |
|---|---|---|---|---|
| [resolverTrabajo](#resolvertrabajo) | Condición | `sin_permiso`, `no_encontrado`, `limite_reintentos` | `trabajo.reintentar`, `trabajo.descartar` | La segunda vez da no_encontrado: ya no está en revisión. |
| [solicitarAlertas](#solicitaralertas) | `direccion.leer` | `sin_permiso` | Ninguno | Dentro del mismo minuto no encola otro. |

### resolverTrabajo

Devuelve a la cola o descarta un trabajo que agotó sus reintentos.

- **Entrada:** Trabajo y decisión.
- **Actor:** direccion.aprobar para los de la organización; soporte.reintentar también para los de la plataforma, sin poder descartar.
- **Precondiciones:** Está en revisión manual. No se reintentó ya 3 veces a mano.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `no_encontrado`, `limite_reintentos`
- **Repetición:** La segunda vez da no_encontrado: ya no está en revisión.
- **Concurrencia:** Bloquea el trabajo.
- **Auditoría:** `trabajo.reintentar`, `trabajo.descartar`

### solicitarAlertas

Pide evaluar las alertas ahora.

- **Entrada:** Ninguna.
- **Actor:** `direccion.leer`
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`
- **Efectos secundarios:** Encola un trabajo.
- **Repetición:** Dentro del mismo minuto no encola otro.
- **Concurrencia:** La clave única lo garantiza.
- **Auditoría:** Ninguno
