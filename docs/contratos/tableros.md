# Módulo tableros

> Generado desde el código con `npm run docs:generar`. No se edita a mano; el control de auditoría detecta si se desvía.

Traduce la edición de una celda al caso de uso que corresponde. No tiene reglas ni escribe datos.

**Tablas que controla:** Ninguno

**Módulos que puede usar:** `nucleo`, `columnas`, `comercial`, `finanzas`, `operaciones`

**Reglas que protege:**

- Lo que no está en su lista no se edita por celda.
- En una edición de varias filas, cada una es independiente.

**Transacciones:** Una por fila, la del caso de uso.

No ofrece operaciones propias.
