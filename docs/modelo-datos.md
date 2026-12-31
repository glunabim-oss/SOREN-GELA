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
tableros: columnas propias ─ etiquetas y valores (uno por columna y registro)
técnico: trabajos ─ intentos · incidentes · procesos · respaldos · alertas técnicas
transversal: propuestas, auditoría, idempotencia, importaciones, referencias externas
```

## Identidad y unicidad

- Cada registro tiene un identificador UUID. Los nombres y códigos nunca se usan como clave de integración.
- El código de proyecto es único por organización en su forma normalizada: `ID-165` e `ID-0165` son el mismo. Un código en uso produce un conflicto visible que nombra al proyecto que lo tiene.
- Hay un proyecto por oportunidad como máximo, y un presupuesto aprobado por oportunidad.
- La referencia a Monday (tablero, elemento y dirección) se guarda aparte del proyecto.

## Vistas guardadas

- `vistas` guarda cómo mirar un tablero: forma, búsqueda, filtros, orden, agrupación y columnas ocultas. No contiene registros ni importes, por eso se elimina de verdad.
- Es personal o del equipo. El nombre es único entre las del equipo de un tablero y entre las de cada persona.
- `contenido` es JSON porque describe la pantalla: apunta a columnas de SOREN y propias. Si una desaparece, la vista la ignora, y avisa si filtraba por ella.
- Una vista nunca amplía el acceso: filtra las filas que el servidor ya autorizó. A quien puede ver menos registros se le oculta el valor de un filtro que no reconoce.

## Segundo factor

- `segundos_factores` guarda por persona el secreto vigente y, mientras cambia de celular, el nuevo. Ambos cifrados. `codigos_respaldo` guarda solo huellas hechas con clave.
- `ingresos_pendientes` existe entre la clave y el código. Está aparte de `sesiones` para que nada lo confunda con una.
- `sesiones.con_segundo_factor` dice si la sesión lo presentó. Con un factor activo, sin esa marca no vale.

## Columnas propias

La empresa agrega columnas a clientes, oportunidades, proyectos, tareas, entregables, cuotas y gastos. No reemplazan los campos de SOREN.

- Cada valor tiene su tipo real (texto, número, fecha, etiqueta, persona, sí o no, enlace) y una clave foránea al registro, a su columna y, si corresponde, a la etiqueta o a la persona. La base rechaza un valor de otro tipo, de otra organización o con la etiqueta de otra columna.
- Una columna pertenece a un tipo de registro: una de tareas aparece en el plan de todos los proyectos.
- El tipo no cambia. Archivar una columna o una etiqueta conserva sus datos.
- Ver o escribir un valor exige lo mismo que ver o modificar su registro. Crear columnas exige además `tableros.columnas`, que tienen Administración, Dirección, Comercial, Finanzas y Operaciones.
- Una columna numérica no puede llamarse cobrado, pagado, recibido, liquidado ni reembolsado. Ningún indicador usa estos datos y no llegan al portal.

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
