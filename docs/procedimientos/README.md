# Procedimientos

Cada uno dice cómo confirmar el problema, qué hacer, qué no hacer y cuándo escalar. Los comandos se ejecutan en el servidor, dentro de `despliegue/`.

| Situación | Procedimiento |
|---|---|
| SOREN no abre o falla mucho | [Caída del servicio](caida-del-servicio.md) |
| `/api/salud/listo` responde 503 | [Base de datos no disponible](base-de-datos-no-disponible.md) |
| No se pueden subir ni bajar archivos | [Almacenamiento no disponible](almacenamiento-no-disponible.md) |
| Alertas y trabajos no avanzan | [Worker detenido](worker-detenido.md) |
| Queda poco espacio | [Disco lleno](disco-lleno.md) |
| «No tienes permiso» inesperado | [Error de permisos](error-de-permisos.md) |
| Un importe no cuadra | [Cobro inconsistente](cobro-inconsistente.md) |
| La versión nueva no arranca | [Despliegue fallido](despliegue-fallido.md) |
| Hay que recuperar datos | [Restauración](restauracion.md) |
| Alguien entró o vio lo que no debía | [Acceso no autorizado](acceso-no-autorizado.md) |

## Reglas comunes

- **Primero distingue.** Una indisponibilidad técnica (algo no responde) se puede resolver reiniciando una vez. Una inconsistencia de negocio (dos datos se contradicen) no: reiniciar solo la oculta.
- **Un reinicio manual por proceso.** Si no se recupera, escala; no lo repitas.
- **Nunca** modifiques saldos, cobros o auditoría directamente en la base, amplíes permisos para «probar» ni borres registros financieros.
- **Anota** hora, versión, código de correlación y lo que hiciste. En Soporte técnico puedes rastrear el código y descargar un diagnóstico sin datos de clientes.
- **Escalar** es avisar a la persona responsable. Hoy esas personas no están asignadas: ver [estado](../estado.md).

## Qué se recupera solo

| Acción automática | Condición | Límite | Después |
|---|---|---|---|
| Reintentar un trabajo | Falló y es idempotente | 5 intentos, cada vez más espaciados | Pasa a revisión manual y avisa |
| Retomar un trabajo interrumpido | Su proceso murió y venció el bloqueo | Cuenta como intento | El intento perdido queda como «interrumpido» |
| Reconectar a la base | La base volvió | Sin límite, por solicitud | `/api/salud/listo` vuelve a 200 |
| Reiniciar un contenedor caído | El proceso terminó (Docker) | Más de 3 en 15 minutos abre una alerta | Escala a una persona |

Nada más es automático. Un trabajo en revisión admite 3 reintentos manuales; después hay que investigar. Ningún cobro, pago o liquidación se ejecuta ni se repite desde un trabajo.
