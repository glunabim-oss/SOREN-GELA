# Modelo de datos

El esquema completo está en `src/datos/esquema.ts`; las reglas que no se expresan ahí (disparadores y vistas) en `0001_reglas.sql` y `0004_protecciones.sql`, dentro de `src/datos/migraciones/`.

```
organización ─ usuarios (membresías con roles) ─ credenciales de servicio
cliente ─ contactos
   └ oportunidad ─ seguimientos
        └ presupuesto (versiones) ─ cuotas propuestas
             └ proyecto ─ fases ─ tareas ─ subtareas y dependencias
                  ├ hitos · entregables ─ revisiones · documentos ─ versiones
                  ├ cuotas pactadas ─ aplicaciones de cobro ─ cobros
                  ├ acuerdos de reparto ─ liquidaciones ─ pagos a participantes
                  ├ gastos
                  └ publicaciones ─ accesos del portal
técnico: trabajos ─ intentos · incidentes · procesos · respaldos · alertas técnicas
transversal: propuestas, auditoría, idempotencia, importaciones, referencias externas
```

## Identidad y unicidad

- Cada registro tiene un identificador UUID. Los nombres y códigos nunca se usan como clave de integración.
- El código de proyecto es único por organización en su forma normalizada: `ID-165` e `ID-0165` son el mismo. Un código en uso produce un conflicto visible que nombra al proyecto que lo tiene.
- Hay un proyecto por oportunidad como máximo, y un presupuesto aprobado por oportunidad.
- La referencia a Monday (tablero, elemento y dirección) se guarda aparte del proyecto.

## Estados y transiciones

| Entidad | Estados |
|---|---|
| Oportunidad | Nueva → En estudio → Propuesta enviada → Pre-cierre → Ganada. Perdida desde cualquiera abierta, con motivo; puede reabrirse. Ganada solo se alcanza adjudicando. |
| Presupuesto | Borrador → Enviado → Aprobado, Rechazado o Reemplazado. Aprobado exige el documento aceptado y no se modifica más. |
| Proyecto | En desarrollo ↔ Congelado; En desarrollo ↔ Terminado; Cancelado es definitivo. |
| Tarea | Pendiente, En curso, En revisión, Bloqueada, Completada, Cancelada. No inicia si depende de otra sin terminar. |
| Entregable | Pendiente → En revisión → Observado o Aprobado → Entregado. Cada paso es una revisión numerada. |
| Cuota | Prevista, Parcial, Vencida o Cobrada. Se calcula desde los cobros; nadie la marca a mano. |
| Gasto | Pendiente → Aprobado → Pagado, o Rechazado. |

Las transiciones exactas están en `src/dominio/estados.ts`.

## Archivo y eliminación

No hay botones de borrar. Un cliente se desactiva, un documento se archiva, un cobro se anula con motivo, un acceso se revoca y una publicación se retira. Todo queda en el historial. La auditoría no admite modificaciones ni eliminaciones, ni siquiera desde la aplicación.
