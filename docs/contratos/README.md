# Contratos de los módulos

> Generado desde el código con `npm run docs:generar`. No se edita a mano; el control de auditoría detecta si se desvía.

Todo caso de uso que cambia datos o entrega un archivo pasa por `operacion()`, que lo une a su contrato. En las pruebas, un error o evento no declarado hace fallar la operación. Los errores técnicos (`5xx`) pueden ocurrir en cualquiera y no se repiten en cada contrato.

| Módulo | Responsabilidad | Usa | Operaciones |
|---|---|---|---|
| [comercial](comercial.md) | Relación con el cliente hasta que acepta un presupuesto: cartera, oportunidades, seguimiento y presupuestos con sus versiones. | `nucleo` | 12 |
| [adjudicacion](adjudicacion.md) | El nacimiento de un proyecto. Es el único lugar donde un presupuesto aprobado se convierte en proyecto, plan y cuotas previstas, y donde se ingresa uno que ya estaba en marcha. | `nucleo`, `comercial`, `trabajos` | 3 |
| [finanzas](finanzas.md) | Dinero pactado, recibido, repartido y gastado. Ninguna otra parte de SOREN calcula ni guarda importes financieros. | `nucleo` | 12 |
| [operaciones](operaciones.md) | El proyecto y su plan: estado, fases, tareas, hitos, entregables, equipo y plantillas. | `nucleo` | 14 |
| [documentos](documentos.md) | Registro, versiones y descarga autorizada de archivos. Es el único módulo interno que usa el adaptador de almacenamiento. | `nucleo`, `comercial` | 4 |
| [portal](portal.md) | Lo que ve el cliente: publicaciones, accesos y descargas. El lado del cliente es de solo lectura y corre con un usuario de base que no alcanza proyectos ni finanzas. | `nucleo`, `identidad` | 6 |
| [columnas](columnas.md) | Columnas que la empresa agrega a sus tableros, sus etiquetas y sus valores. | `nucleo`, `elementos`, `operaciones` | 5 |
| [consistencia](consistencia.md) | Comprueba que los datos de negocio cuadren. Solo lee: informa y nunca corrige. | `nucleo` | 0 |
| [direccion](direccion.md) | Indicadores, actividad, aprobación de propuestas y búsqueda. Lee todas las áreas y escribe solo propuestas. | `nucleo`, `finanzas`, `operaciones` | 2 |
| [elementos](elementos.md) | Conversación e historial, comunes a cualquier registro. | `nucleo`, `comercial`, `finanzas`, `operaciones`, `direccion` | 1 |
| [idempotencia](idempotencia.md) | Garantiza que una escritura repetida de la API devuelva la primera respuesta. | `nucleo` | 0 |
| [identidad](identidad.md) | Cuentas, claves, sesiones, credenciales de servicio y límite de intentos. | `nucleo` | 6 |
| [incidentes](incidentes.md) | Registro de fallos técnicos y latido de los procesos. | Ninguno | 0 |
| [migracion](migracion.md) | Carga de registros de Monday a revisión y su conciliación. Nunca escribe en Monday. | `nucleo`, `adjudicacion` | 2 |
| [nucleo](nucleo.md) | Actor, autorización, validación, auditoría y paginación. No contiene reglas de un área. | Ninguno | 0 |
| [panorama](panorama.md) | Resume las cuatro áreas para el edificio de la entrada y para la vista propia de cada una. Solo lee. | `nucleo`, `operaciones` | 0 |
| [segundofactor](segundofactor.md) | Segundo factor: código temporal del celular, códigos de respaldo y exigencia por organización. | `nucleo`, `identidad` | 7 |
| [soporte](soporte.md) | Estado de la plataforma, supervisión, alertas técnicas y paquete de diagnóstico. | `nucleo`, `consistencia` | 2 |
| [tableros](tableros.md) | Traduce la edición de una celda al caso de uso que corresponde. No tiene reglas ni escribe datos. | `nucleo`, `columnas`, `comercial`, `finanzas`, `operaciones` | 0 |
| [trabajos](trabajos.md) | Cola de trabajos en segundo plano y alertas de negocio. | `nucleo`, `identidad`, `incidentes`, `soporte` | 2 |
| [vistas](vistas.md) | Maneras guardadas de mirar un tablero: filtros, orden, grupos y columnas visibles. | `nucleo` | 4 |
