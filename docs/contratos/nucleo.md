# Módulo nucleo

> Generado desde el código con `npm run docs:generar`. No se edita a mano; el control de auditoría detecta si se desvía.

Actor, autorización, validación, auditoría y paginación. No contiene reglas de un área.

**Tablas que controla:** `auditoria`

**Módulos que puede usar:** Ninguno

**Reglas que protege:**

- Todo evento guarda quién puede verlo; sin clasificación, solo un administrador.
- La auditoría solo admite inserciones; la base lo impide a cualquier usuario.

**Transacciones:** La auditoría se escribe en la transacción de la operación: no hay cambio sin su evento ni evento sin su cambio.

No ofrece operaciones propias.
