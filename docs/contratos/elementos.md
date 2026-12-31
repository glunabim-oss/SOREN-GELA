# Módulo elementos

> Generado desde el código con `npm run docs:generar`. No se edita a mano; el control de auditoría detecta si se desvía.

Conversación e historial, comunes a cualquier registro.

**Tablas que controla:** `comentarios`

**Módulos que puede usar:** `nucleo`, `comercial`, `finanzas`, `operaciones`, `direccion`

**Reglas que protege:**

- Leer o escribir exige poder ver el registro.
- Cada comentario pertenece a un solo registro.

**Transacciones:** Cada comentario se confirma solo.

## Operaciones

| Operación | Permisos | Errores | Eventos de auditoría | Al repetir |
|---|---|---|---|---|
| [comentar](#comentar) | Condición | `sin_permiso`, `validacion`, `no_encontrado` | Ninguno | Repetirla crea otro registro. La API lo evita con Idempotency-Key; la interfaz desactiva el botón mientras envía. |

### comentar

Escribe en la conversación de un registro.

- **Entrada:** Registro y texto.
- **Actor:** Poder ver el registro. Solo personas.
- **Precondiciones:** El registro existe y es visible.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`
- **Repetición:** Repetirla crea otro registro. La API lo evita con Idempotency-Key; la interfaz desactiva el botón mientras envía.
- **Concurrencia:** No compite con otras operaciones.
- **Auditoría:** Ninguno
