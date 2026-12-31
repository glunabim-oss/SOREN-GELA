# Cobro inconsistente

**Es un problema de negocio, no técnico.** No lo resuelve soporte ni un reinicio, y nadie ajusta un saldo para que cuadre.

**Señales:** «Hay datos de negocio que no cuadran», o alguien de Finanzas nota una diferencia.

## Confirmar

Soporte técnico muestra qué comprobación falla y los identificadores, sin importes. Finanzas los abre en SOREN y revisa el historial de cada registro.

| Comprobación | Causa habitual | Quién decide |
|---|---|---|
| Cuota con más cobrado que pactado | Datos importados o escritos fuera de SOREN | Finanzas |
| Cobro que no suma su importe | Escritura fuera de SOREN | Finanzas y soporte |
| Liquidación que no suma el neto | Escritura fuera de SOREN | Finanzas y soporte |
| Neto de cuota descuadrado | Distribuciones anteriores a la corrección del redondeo | Finanzas |
| Terminado con tareas abiertas | Cierre anterior a la corrección | Operaciones |

SOREN y la propia base impiden crear estas diferencias por la vía normal. Si aparece una **nueva**, alguien escribió directamente en la base o hay un error: además de Finanzas, avisa a soporte.

## Actuar

1. Finanzas contrasta con el comprobante bancario.
2. Un cobro mal registrado y **sin distribuir** se anula con su motivo y se registra de nuevo. Ambos quedan en la historia.
3. Un cobro **ya distribuido** no tiene todavía una operación de reverso. Anota la diferencia y escala; no la corrijas en la base.

**No hagas:** repetir un cobro o pago para «ver si ahora cuadra». Para reproducir el problema, usa una copia restaurada o datos sintéticos.
