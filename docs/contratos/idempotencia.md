# Módulo idempotencia

> Generado desde el código con `npm run docs:generar`. No se edita a mano; el control de auditoría detecta si se desvía.

Garantiza que una escritura repetida de la API devuelva la primera respuesta.

**Tablas que controla:** `idempotencia`

**Módulos que puede usar:** `nucleo`

**Reglas que protege:**

- La clave pertenece al actor.
- Reutilizarla con otro contenido da conflicto.

**Transacciones:** La respuesta se guarda en la misma transacción que el efecto.

No ofrece operaciones propias.
