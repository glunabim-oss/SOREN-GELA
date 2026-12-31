# Reglas financieras

Todo el cálculo está en `src/dominio/dinero.ts` y `src/dominio/cuotas.ts`.

## Seis importes que no se mezclan

| Importe | De dónde sale |
|---|---|
| Presupuestado | Presupuesto aprobado |
| Pactado | Cuota creada al adjudicar |
| Cobrado | Suma de cobros reales vigentes aplicados a la cuota |
| Pendiente | Pactado menos cobrado |
| Corresponde a cada participante | Neto de un cobro distribuido, según el acuerdo |
| Liquidado | Pagos efectivamente hechos a ese participante |

Un cobro exige fecha, importe, origen y número de comprobante, y no admite fechas futuras. El archivo de respaldo se puede adjuntar después; mientras falte, la lista de cobros lo señala. El flujo de caja se deriva de cobros, pagos a participantes y gastos pagados: no se digita ni incluye previsiones. Un cobro que paga cuotas de varios proyectos aparece como una fila por proyecto, con su parte.

## Números

- **Representación.** Enteros de diezmilésimas en el código y `numeric(18,4)` en la base. Nunca coma flotante.
- **Decimales.** CLP 0, USD 2, UF 4.
- **Porcentajes.** En puntos: `19` significa 19 %. La división por 100 ocurre en un solo lugar.
- **Redondeo.** Mitad hacia arriba, una sola vez y a los decimales de la moneda.
- **Repartos.** El resto se asigna por mayores fracciones, así las partes suman siempre el total. Por ejemplo, $1.190.001 en dos mitades da $595.001 y $595.000.
- **Cobros parciales.** El neto y el reparto de cada cobro se calculan sobre el total acumulado de la cuota, menos lo ya asignado. Al completarse, la suma es exactamente el neto pactado.
- **Impuesto.** Cada presupuesto guarda su tasa. El impuesto se calcula sobre el neto total y luego se reparte entre las cuotas.

## Monedas y UF

Nunca se suman monedas distintas: los totales aparecen por moneda. Una cuota en UF puede cobrarse en pesos; en ese caso se registran el valor de la UF, su fecha y su fuente, y se conserva la equivalencia usada. El valor se ingresa a mano: todavía no hay consulta automática.

## Reparto interno

El acuerdo es por proyecto, tiene versiones y fecha de vigencia, y sus partes deben sumar 100 %. Cambiarlo no altera lo ya distribuido. Un cobro distribuido no se puede anular desde la interfaz.

## Comprobaciones

SOREN revisa cada hora que los importes cuadren (`src/modulos/consistencia.ts`) y avisa si algo no lo hace. Nunca corrige: lo decide Finanzas con el [procedimiento](procedimientos/cobro-inconsistente.md).

## Rentabilidad

No se muestra. Exige costos completos por proyecto, incluidas las horas, que aún no se registran.
