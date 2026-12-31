# Trazabilidad y observación

## Seguir una solicitud

Todo lo que entra recibe un identificador de correlación y lo lleva hasta el final:

```
petición → sesión o credencial → caso de uso → transacción ─→ auditoría (correlación, operación)
                                      │              └──────→ trabajo (hereda la correlación) → intento 1, 2… → resultado
                                      └─ si falla ─→ incidente (correlación, código, dependencia)
```

La persona ve los primeros 8 caracteres cuando algo falla. La API lo devuelve en `X-Correlacion`. En Soporte técnico, «Rastrear un código» muestra eventos, trabajos, intentos e incidentes de esa solicitud, sin importes ni textos de negocio. Quien llama a la API puede enviar su propio `X-Solicitud`, que se anota junto al de SOREN sin reemplazarlo.

## Tres registros separados

| | Auditoría de negocio | Registro técnico | Métricas |
|---|---|---|---|
| Responde | Quién cambió qué, cuándo y por qué | Por qué falló | Cuánto, con qué frecuencia y qué tan rápido |
| Dónde | Tabla `auditoria` | Salida de cada proceso, en JSON; fallos agrupados en `incidentes` | Memoria de cada proceso, en `/api/salud/detalle?formato=prometheus` |
| Quién lo ve | Cada evento, según el permiso de su área | Quien administra el servidor; incidentes, soporte | El monitor, con `SOPORTE_TOKEN` |
| Se puede editar | No: la base lo rechaza, también al dueño de las tablas | Rota | Se reinicia con el proceso |
| Se conserva | Sin vencimiento | 50 MB por servicio; incidentes, 180 días después de atendidos | Desde el último arranque |

### Campos del registro técnico

`ts`, `nivel`, `evento`, `version`, `revision` (commit), `ambiente`, `superficie`, `correlacion`, `operacion`, `organizacion`, `proyectos`, `actorTipo`, `actor` (identificador), `resultado`, `codigo`, `dependencia`, `trabajo`, `intento`, `ms`, `acciones` y `registros` (tipo e identificador).

**No se registran** claves, tokens, cookies, cuerpos de solicitudes, documentos, correos, nombres ni importes. Los errores de la base se guardan con su código y la restricción, sin la consulta ni sus valores. Una segunda barrera (`sanear`) quita lo que parezca un secreto aunque llegue por error.

### Visibilidad de los eventos

Cada evento guarda al crearse qué permiso exige, según el registro que tocó. Quien no ve Finanzas no ve sus eventos en la actividad del proyecto, en el historial de un registro ni en Dirección. Un evento sin clasificar solo lo ve un administrador. La tabla completa está en la [matriz de permisos](matriz-permisos.md).

## Retención

| Dato | Se conserva |
|---|---|
| Auditoría | Siempre |
| Trabajos terminados y sus intentos | 90 días |
| Alertas e incidentes cerrados | 180 días. Un incidente sin repetirse en 30 días se cierra solo |
| Respuestas para repetición de la API | 7 días |
| Latidos de procesos | 7 días |
| Registros de contenedores | 5 archivos de 10 MB por servicio |
| Respaldos locales | Los últimos 30 |

## Salud

| Dirección | Quién | Responde |
|---|---|---|
| `/api/salud/vivo` | Pública | El proceso atiende. No consulta dependencias |
| `/api/salud/listo` | Pública | Llega a la base. La usa Docker |
| `/api/salud` | Pública | Todo funciona, también los archivos |
| `/api/salud/detalle` | Solo gestión, con `SOPORTE_TOKEN` | Procesos, cola, recursos, respaldos, alertas y métricas |

Las públicas responden solo un estado, sin nombrar qué falló.

## Monitor externo

`despliegue/monitor.sh` comprueba ambos dominios, el tiempo de respuesta, los certificados y el estado interno. Debe correr **fuera** del VPS: desde dentro no puede avisar que el VPS cayó. Solo necesita `bash`, `curl` y `openssl`. Ejemplo de `cron` cada 5 minutos, con las variables en un archivo protegido:

```
*/5 * * * * set -a; . /etc/soren-monitor.env; /opt/soren-monitor/monitor.sh 2>&1 | logger -t soren-monitor
```

También sirve un servicio que vigile direcciones, apuntado a `/api/salud/listo` en ambos dominios. Elegirlo y contratarlo queda pendiente. No uses el servidor de LIV sin acordarlo antes.

## Alertas

La lista con severidad, condición, periodo, responsable, recuperación y procedimiento está en [alertas.md](alertas.md). **No hay atención 24/7:** faltan un canal, personas responsables y horarios.

## Objetivos de servicio, por validar

Son propuestas para discutir, **no garantías**. Ninguno se ha medido en el VPS.

| Objetivo | Propuesta | Qué falta para validarlo |
|---|---|---|
| Disponibilidad mensual de gestión y portal | 99,5 % (unas 3 h 40 min de caída) | Un mes de monitor externo |
| Pérdida máxima de datos | 24 horas, con un respaldo diario | Copia externa funcionando. Bajarla exige respaldos más frecuentes o archivado continuo |
| Tiempo de recuperación, mismo servidor | 1 hora | Un simulacro en el VPS |
| Tiempo de recuperación, servidor nuevo | 4 horas | Un simulacro completo |
| Respuesta de acciones y API, 95 % | Bajo 1 segundo | Uso real durante un mes |

## Límites conocidos

- La latencia interna cubre las acciones y la API, no el dibujo de páginas. Esa la mide el monitor externo.
- Las métricas no tienen historia: para verla hay que guardarlas en un servicio externo.
- Si la base está caída, el incidente queda solo en el registro técnico.
- Las lecturas no se auditan una por una. Las descargas de archivos quedan solo en el registro técnico, que rota.
