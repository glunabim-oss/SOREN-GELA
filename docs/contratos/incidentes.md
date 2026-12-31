# Módulo incidentes

> Generado desde el código con `npm run docs:generar`. No se edita a mano; el control de auditoría detecta si se desvía.

Registro de fallos técnicos y latido de los procesos.

**Tablas que controla:** `incidentes`, `procesos`

**Módulos que puede usar:** Ninguno

**Reglas que protege:**

- Los fallos iguales se agrupan en un incidente con contador.
- No guarda datos de negocio.
- Si la base no responde, el fallo queda en el registro técnico.

**Transacciones:** Fuera de la transacción que falló: el incidente sobrevive aunque la operación se deshaga.

No ofrece operaciones propias.
