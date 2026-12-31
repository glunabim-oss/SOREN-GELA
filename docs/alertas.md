# Alertas técnicas

> Generado desde el código con `npm run docs:generar`. No se edita a mano; el control de auditoría detecta si se desvía.

- Crítica: SOREN no atiende o puede perder datos
- Alta: una parte falla o fallará pronto
- Media: revisar durante la jornada

Las internas las evalúa el worker cada minuto. Las externas dependen del monitor instalado fuera del servidor, que también vigila al propio worker. Lo ocurrido en una misma evaluación sale en un solo aviso y una alerta abierta no se vuelve a avisar.

**Canal:** el webhook `AVISOS_WEBHOOK`, sin configurar. Hasta definirlo, las alertas solo se ven en Soporte técnico. **Responsables:** son roles; falta asignar personas y horarios, por lo que hoy no existe atención continua.

| Alerta | Severidad | Condición | Se abre tras | Se recupera con | Responsable | Origen | Procedimiento |
|---|---|---|---|---|---|---|---|
| El worker no da señales | critica | Sin latido en los últimos 3 minutos | Inmediata | Vuelve el latido | Soporte técnico | interna | [worker-detenido](procedimientos/worker-detenido.md) |
| Gestión no da señales | critica | Sin latido en los últimos 3 minutos | Inmediata | Vuelve el latido | Soporte técnico | interna | [caida-del-servicio](procedimientos/caida-del-servicio.md) |
| El portal no da señales | critica | Sin latido en los últimos 3 minutos | Inmediata | Vuelve el latido | Soporte técnico | interna | [caida-del-servicio](procedimientos/caida-del-servicio.md) |
| Un proceso se reinicia una y otra vez | alta | Más de 3 arranques del mismo tipo en 15 minutos | Inmediata | 15 minutos sin superar ese número | Soporte técnico | interna | [caida-del-servicio](procedimientos/caida-del-servicio.md) |
| El almacenamiento de archivos no responde | critica | Gestión o el portal no logran acceder | 3 min | Una comprobación correcta | Soporte técnico | interna | [almacenamiento-no-disponible](procedimientos/almacenamiento-no-disponible.md) |
| Demasiadas solicitudes con fallo | alta | Al menos 5 fallos y 5 % de las solicitudes en 5 minutos | 2 min | Bajo ese umbral | Soporte técnico | interna | [caida-del-servicio](procedimientos/caida-del-servicio.md) |
| SOREN responde lento | media | El 5 % más lento supera 3 segundos, con al menos 20 solicitudes en 5 minutos | 10 min | Bajo ese umbral | Soporte técnico | interna | [caida-del-servicio](procedimientos/caida-del-servicio.md) |
| Un mismo fallo se repite | alta | Un incidente abierto con 10 o más ocurrencias, la última hace menos de 15 minutos | Inmediata | 15 minutos sin repetirse o incidente atendido | Soporte técnico | interna | [caida-del-servicio](procedimientos/caida-del-servicio.md) |
| Los trabajos se están acumulando | alta | Un trabajo lleva más de 10 minutos esperando | Inmediata | Ninguno espera más de 10 minutos | Soporte técnico | interna | [worker-detenido](procedimientos/worker-detenido.md) |
| Hay trabajos que agotaron sus reintentos | media | Al menos uno en revisión manual | Inmediata | Todos resueltos por una persona | Soporte técnico | interna | [worker-detenido](procedimientos/worker-detenido.md) |
| Queda poco espacio en disco | alta | Menos de 15 % libre | 5 min | 15 % libre o más | Soporte técnico | interna | [disco-lleno](procedimientos/disco-lleno.md) |
| El disco está por llenarse | critica | Menos de 5 % libre | Inmediata | 5 % libre o más | Soporte técnico | interna | [disco-lleno](procedimientos/disco-lleno.md) |
| Queda poca memoria | alta | Menos de 10 % disponible | 10 min | 10 % disponible o más | Soporte técnico | interna | [caida-del-servicio](procedimientos/caida-del-servicio.md) |
| El procesador está saturado | media | Carga de más del doble de los núcleos | 15 min | Bajo ese umbral | Soporte técnico | interna | [caida-del-servicio](procedimientos/caida-del-servicio.md) |
| No hay un respaldo correcto reciente | critica | El último respaldo correcto tiene más de 26 horas o no existe | Inmediata | Un respaldo correcto | Soporte técnico | interna | [restauracion](procedimientos/restauracion.md) |
| Los respaldos no están saliendo del servidor | alta | Más de 50 horas sin una copia externa correcta | Inmediata | Una copia externa correcta | Soporte técnico | interna | [restauracion](procedimientos/restauracion.md) |
| Hace mucho que no se prueba restaurar | media | Más de 35 días sin una verificación correcta | Inmediata | Una verificación correcta | Soporte técnico | interna | [restauracion](procedimientos/restauracion.md) |
| Hay datos de negocio que no cuadran | alta | Al menos una comprobación de consistencia con casos (cada hora) | Inmediata | Una persona resuelve los casos. Nunca se corrigen solos | Finanzas y soporte | interna | [cobro-inconsistente](procedimientos/cobro-inconsistente.md) |
| La base no tiene el esquema que espera esta versión | critica | Faltan migraciones por aplicar | Inmediata | La base y la versión coinciden | Soporte técnico | interna | [despliegue-fallido](procedimientos/despliegue-fallido.md) |
| La última actualización no se completó | alta | Terminó fallida o revertida, o lleva más de 30 minutos en curso | Inmediata | Otra versión queda instalada | Soporte técnico | interna | [despliegue-fallido](procedimientos/despliegue-fallido.md) |
| gestion no responde desde Internet | critica | Dos comprobaciones seguidas fallidas | 5 min | Una comprobación correcta | Soporte técnico | externa | [caida-del-servicio](procedimientos/caida-del-servicio.md) |
| clientes no responde desde Internet | critica | Dos comprobaciones seguidas fallidas | 5 min | Una comprobación correcta | Soporte técnico | externa | [caida-del-servicio](procedimientos/caida-del-servicio.md) |
| Un certificado vence pronto | alta | Vence en menos de 14 días | Inmediata | Certificado renovado | Soporte técnico | externa | [caida-del-servicio](procedimientos/caida-del-servicio.md) |
