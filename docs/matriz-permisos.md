# Matriz de permisos

> Generado desde el código con `npm run docs:generar`. No se edita a mano; el control de auditoría detecta si se desvía.

## Personas y servicios

Una persona puede tener varios roles. «Servicio» es el máximo que puede recibir una credencial como la de LIV, no lo que recibe por defecto.

| Permiso | Administrador | Dirección | Comercial | Finanzas | Operaciones | Soporte técnico | Colaborador | Servicio |
|---|---|---|---|---|---|---|---|---|
| Ver clientes, oportunidades y presupuestos<br>`comercial.leer` | Sí | Sí | Sí | Sí |  |  |  | Sí |
| Crear y modificar registros comerciales<br>`comercial.editar` | Sí | Sí | Sí |  |  |  |  |  |
| Aprobar presupuestos<br>`comercial.aprobar` | Sí | Sí |  |  |  |  |  |  |
| Adjudicar y crear el proyecto<br>`comercial.adjudicar` | Sí | Sí |  |  |  |  |  |  |
| Ver cuotas, cobros, liquidaciones y gastos<br>`finanzas.leer` | Sí | Sí |  | Sí |  |  |  | Sí |
| Registrar cobros, gastos y acuerdos<br>`finanzas.editar` | Sí | Sí |  | Sí |  |  |  |  |
| Registrar pagos a participantes<br>`finanzas.liquidar` | Sí | Sí |  | Sí |  |  |  |  |
| Ver los proyectos en los que participa<br>`proyectos.leer` | Sí | Sí | Sí | Sí | Sí |  | Sí | Sí |
| Ver todos los proyectos<br>`proyectos.leer_todos` | Sí | Sí | Sí | Sí | Sí |  |  | Sí |
| Modificar proyectos, equipo y entregables<br>`proyectos.editar` | Sí | Sí |  |  | Sí |  |  |  |
| Crear y actualizar tareas<br>`tareas.editar` | Sí | Sí | Sí | Sí | Sí |  | Sí | Sí |
| Subir y vincular documentos<br>`documentos.editar` | Sí | Sí | Sí | Sí | Sí |  | Sí |  |
| Publicar avances y gestionar accesos de clientes<br>`portal.publicar` | Sí | Sí |  |  | Sí |  |  |  |
| Ver indicadores, actividad y supervisión<br>`direccion.leer` | Sí | Sí |  |  |  |  |  |  |
| Resolver propuestas pendientes<br>`direccion.aprobar` | Sí | Sí |  |  |  |  |  |  |
| Proponer cambios para aprobación<br>`propuestas.crear` | Sí | Sí | Sí | Sí | Sí |  | Sí | Sí |
| Agregar columnas propias y compartir vistas en los tableros de su área<br>`tableros.columnas` | Sí | Sí | Sí | Sí | Sí |  |  |  |
| Administrar usuarios, credenciales e importaciones<br>`configuracion.administrar` | Sí |  |  |  |  |  |  |  |
| Ver el estado técnico, incidentes y paquete de diagnóstico<br>`soporte.diagnosticar` | Sí |  |  |  |  | Sí |  |  |
| Devolver a la cola trabajos técnicos en revisión<br>`soporte.reintentar` | Sí |  |  |  |  | Sí |  |  |

## Quién ve cada evento de auditoría

| Registro | Permiso para verlo |
|---|---|
| cliente | `comercial.leer` |
| oportunidad | `comercial.leer` |
| presupuesto | `comercial.leer` |
| cuota | `finanzas.leer` |
| cobro | `finanzas.leer` |
| acuerdo | `finanzas.leer` |
| liquidacion | `finanzas.leer` |
| gasto | `finanzas.leer` |
| participante | `finanzas.leer` |
| proyecto | `proyectos.leer` |
| tarea | `proyectos.leer` |
| hito | `proyectos.leer` |
| entregable | `proyectos.leer` |
| plantilla | `proyectos.leer` |
| publicacion | `proyectos.leer` |
| portal_acceso | `proyectos.leer` |
| usuario | `direccion.leer` |
| credencial | `direccion.leer` |
| organizacion | `direccion.leer` |
| importacion | `direccion.leer` |
| importacion_registro | `direccion.leer` |
| trabajo | `direccion.leer` |
| soporte | `soporte.diagnosticar` |
| documento | Según su ámbito: proyecto, comercial o finanzas |
| propuesta | El del área afectada por la propuesta |
| columna | El del área afectada por la propuesta |
| vista | El del área afectada por la propuesta |

## Usuarios de base de datos

Cada proceso se conecta con el suyo. `soren_migraciones` es dueño de las tablas y solo lo usa la instalación. Entre paréntesis, las únicas columnas permitidas.

| Tabla o vista | gestion | worker | portal | respaldo |
|---|---|---|---|---|
| `acuerdo_partes` | SELECT, INSERT | SELECT |  | SELECT |
| `acuerdos` | SELECT, INSERT | SELECT |  | SELECT |
| `alertas` | SELECT | SELECT, INSERT, UPDATE, DELETE |  | SELECT |
| `alertas_tecnicas` | SELECT | SELECT, INSERT, UPDATE, DELETE |  | SELECT |
| `auditoria` | SELECT, INSERT |  | INSERT | SELECT |
| `clientes` | SELECT, INSERT, UPDATE |  | SELECT (id, nombre) | SELECT |
| `cobro_aplicaciones` | SELECT, INSERT | SELECT |  | SELECT |
| `cobros` | SELECT, INSERT, UPDATE (documento_id, anulado_en, anulado_motivo) | SELECT |  | SELECT |
| `codigos_respaldo` | SELECT, INSERT, UPDATE, DELETE |  |  | SELECT |
| `columna_opciones` | SELECT, INSERT, UPDATE |  |  | SELECT |
| `columna_valores` | SELECT, INSERT, UPDATE, DELETE |  |  | SELECT |
| `columnas_propias` | SELECT, INSERT, UPDATE |  |  | SELECT |
| `comentarios` | SELECT, INSERT |  |  | SELECT |
| `contactos` | SELECT, INSERT, UPDATE |  |  | SELECT |
| `correlativos` | SELECT, INSERT, UPDATE |  |  | SELECT |
| `credenciales_servicio` | SELECT, INSERT, UPDATE |  |  | SELECT |
| `cuotas` | SELECT, INSERT, UPDATE (fecha_prevista, anulada_en, anulada_motivo, actualizado_en) | SELECT |  | SELECT |
| `cuotas_situacion` | SELECT | SELECT |  | SELECT |
| `despliegue_eventos` | SELECT | SELECT |  | SELECT, INSERT |
| `documento_versiones` | SELECT, INSERT |  | SELECT (id, clave_almacen, nombre_archivo, tipo_mime, bytes) | SELECT |
| `documentos` | SELECT, INSERT, UPDATE |  |  | SELECT |
| `entregable_revisiones` | SELECT, INSERT |  |  | SELECT |
| `entregables` | SELECT, INSERT, UPDATE |  |  | SELECT |
| `flujo_caja` | SELECT | SELECT |  | SELECT |
| `gastos` | SELECT, INSERT, UPDATE | SELECT |  | SELECT |
| `hitos` | SELECT, INSERT, UPDATE |  |  | SELECT |
| `idempotencia` | SELECT, INSERT | SELECT (creado_en), DELETE |  | SELECT |
| `importacion_registros` | SELECT, INSERT, UPDATE |  |  | SELECT |
| `importaciones` | SELECT, INSERT |  |  | SELECT |
| `incidentes` | SELECT, UPDATE (resuelto_en) | SELECT, UPDATE (resuelto_en), DELETE |  | SELECT |
| `ingresos_pendientes` | SELECT, INSERT, DELETE | SELECT (expira_en), DELETE |  | SELECT |
| `intentos_acceso` | SELECT, INSERT, DELETE | SELECT (creado_en), DELETE | SELECT, INSERT | SELECT |
| `liquidacion_pagos` | SELECT, INSERT | SELECT |  | SELECT |
| `liquidacion_partes` | SELECT, INSERT, UPDATE (id) | SELECT |  | SELECT |
| `liquidaciones` | SELECT, INSERT | SELECT |  | SELECT |
| `membresias` | SELECT, INSERT, UPDATE |  |  | SELECT |
| `oportunidades` | SELECT, INSERT, UPDATE | SELECT |  | SELECT |
| `organizaciones` | SELECT, UPDATE (exige_segundo_factor) | SELECT | SELECT (id, nombre, es_demostracion) | SELECT |
| `participantes` | SELECT, INSERT, UPDATE |  |  | SELECT |
| `plantilla_versiones` | SELECT, INSERT |  |  | SELECT |
| `plantillas` | SELECT, INSERT, UPDATE |  |  | SELECT |
| `portal_acceso_proyectos` | SELECT, INSERT |  | SELECT | SELECT |
| `portal_accesos` | SELECT, INSERT, UPDATE |  | SELECT (id, organizacion_id, cliente_id, nombre, token_hash, expira_en, revocado_en), UPDATE (ultimo_uso_en) | SELECT |
| `portal_sesiones` | SELECT, DELETE | SELECT (expira_en), DELETE | SELECT, INSERT, DELETE | SELECT |
| `presupuesto_hitos` | SELECT, INSERT, DELETE |  |  | SELECT |
| `presupuestos` | SELECT, INSERT, UPDATE | SELECT |  | SELECT |
| `procesos` | SELECT | SELECT, DELETE |  | SELECT |
| `propuestas` | SELECT, INSERT, UPDATE |  |  | SELECT |
| `proyecto_fases` | SELECT, INSERT |  |  | SELECT |
| `proyecto_miembros` | SELECT, INSERT, UPDATE, DELETE |  |  | SELECT |
| `proyectos` | SELECT, INSERT, UPDATE | SELECT |  | SELECT |
| `publicacion_documentos` | SELECT, INSERT |  | SELECT | SELECT |
| `publicaciones` | SELECT, INSERT, UPDATE (retirada_en) |  | SELECT (id, proyecto_id, version, contenido, publicado_en, retirada_en) | SELECT |
| `referencias_externas` | SELECT, INSERT |  |  | SELECT |
| `respaldos` | SELECT | SELECT |  | SELECT, INSERT |
| `seguimientos` | SELECT, INSERT |  |  | SELECT |
| `segundos_factores` | SELECT, INSERT, UPDATE, DELETE |  |  | SELECT |
| `sesiones` | SELECT, INSERT, DELETE, UPDATE (con_segundo_factor) | SELECT (expira_en), DELETE |  | SELECT |
| `tarea_dependencias` | SELECT, INSERT, DELETE |  |  | SELECT |
| `tareas` | SELECT, INSERT, UPDATE | SELECT |  | SELECT |
| `trabajo_intentos` | SELECT | SELECT, INSERT, UPDATE, DELETE |  | SELECT |
| `trabajos` | SELECT, INSERT, UPDATE | SELECT, INSERT, UPDATE, DELETE |  | SELECT |
| `usuarios` | SELECT, INSERT, UPDATE |  |  | SELECT |
| `vistas` | SELECT, INSERT, UPDATE, DELETE |  |  | SELECT |
