# Catálogo de errores

> Generado desde el código con `npm run docs:generar`. No se edita a mano; el control de auditoría detecta si se desvía.

El código es estable; el mensaje puede cambiar. Los `5xx` se registran como incidente y muestran un código de correlación.

| Código | HTTP | Qué significa | Quién lo resuelve |
|---|---|---|---|
| `validacion` | 400 | Un dato falta o no es válido. | Quien envía los datos. `campos` indica cuáles. |
| `numero_invalido` | 400 | Un importe o porcentaje no es un número admitido. | Quien envía los datos. |
| `decimales_invalidos` | 400 | El importe tiene más decimales que su moneda. | Quien envía los datos. |
| `falta_idempotencia` | 400 | La escritura no incluye Idempotency-Key. | La integración. |
| `no_autenticado` | 401 | No hay una sesión o credencial vigente. | La persona vuelve a ingresar; en la API, se renueva la credencial. |
| `sin_permiso` | 403 | El actor no tiene el permiso necesario. | Un administrador, si corresponde darlo. |
| `no_encontrado` | 404 | El registro no existe o el actor no puede verlo. No se distingue entre ambos. | Quien consulta. |
| `conflicto` | 409 | Choca con un registro existente: código, referencia, RUT o nombre repetido. | Quien envía los datos. |
| `cuerpo_excesivo` | 413 | El cuerpo supera el tamaño admitido. | La integración. |
| `regla_negocio` | 422 | La operación no se permite en la situación actual del registro. | Quien opera, según explica el mensaje. |
| `transicion_invalida` | 422 | El registro no puede pasar de su estado actual al pedido. | Quien opera. |
| `dependencia_pendiente` | 422 | La tarea requiere otra que no ha terminado. | Quien opera. |
| `subtareas_abiertas` | 422 | La tarea tiene subtareas sin resolver. | Quien opera. |
| `tareas_abiertas` | 422 | El proyecto tiene tareas sin resolver y no puede terminarse. | Quien opera. |
| `presupuesto_vencido` | 422 | El presupuesto venció y falta confirmar que se acepta igualmente. | Quien aprueba. |
| `conversion_no_disponible` | 422 | No hay conversión definida entre esas monedas. | Quien opera. |
| `sin_acuerdo` | 422 | El proyecto no tiene acuerdo de reparto vigente en la fecha del cobro. | Finanzas define el acuerdo. |
| `porcentajes_incompletos` | 422 | Los porcentajes no suman 100 %. | Quien opera. |
| `cobro_distribuido` | 422 | El cobro ya se distribuyó y no se puede anular desde la interfaz. | Finanzas, con revisión manual. |
| `limite_reintentos` | 422 | El trabajo ya se reintentó a mano el máximo de veces. | Soporte investiga la causa antes de insistir. |
| `demasiados_intentos` | 429 | Se superó el límite de intentos de ingreso. | Quien ingresa espera el plazo indicado. |
| `interno` | 500 | Fallo no previsto. No se guardó nada de esa operación. | Soporte, con el código de correlación. |
| `archivo_ausente` | 500 | El documento está registrado, pero su archivo no aparece en el almacenamiento. | Soporte: ver almacenamiento-no-disponible. |
| `permiso_de_base` | 500 | El proceso intentó algo que su usuario de base de datos no tiene permitido. | Soporte: ver error-de-permisos. |
| `base_no_disponible` | 503 | La base de datos no responde. | Soporte: ver base-de-datos-no-disponible. |
| `almacen_no_disponible` | 503 | El almacenamiento de archivos no responde. | Soporte: ver almacenamiento-no-disponible. |
| `transaccion_rechazada` | 503 | La base deshizo la operación por competir con otra. Es seguro repetirla. | Quien opera, reintentando. |
| `tiempo_agotado` | 503 | La base tardó demasiado y canceló la operación. | Soporte, si se repite. |
| `espacio_agotado` | 503 | El servidor no tiene espacio para escribir. | Soporte: ver disco-lleno. |
