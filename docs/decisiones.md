# Decisiones de arquitectura

Cada decisión se agrega y no se reescribe: si cambia, se anota una nueva que la reemplaza.

| N.º | Decisión | Por qué | Costo aceptado |
|---|---|---|---|
| 1 | Monolito modular en TypeScript, con un worker aparte | Un equipo pequeño y un VPS. Los límites se declaran en contratos y se comprueban solos | Todos los módulos se publican juntos |
| 2 | La cola de trabajos vive en PostgreSQL | El trabajo se guarda en la misma transacción que lo origina: no se pierde ni sobra. Evita Redis | No sirve para miles de trabajos por segundo |
| 3 | Reglas críticas también en la base | Un error de programación no puede editar un cobro ni borrar auditoría | Cambiarlas exige una migración |
| 4 | El portal lee instantáneas publicadas | Lo interno nunca llega al cliente sin una decisión explícita | Hay que volver a publicar |
| 5 | Contratos en código, no en un documento | `operacion()` une cada caso de uso con su contrato y las pruebas fallan si se desvía. Los documentos se generan | Cada operación nueva exige escribir su contrato |
| 6 | Un usuario de base por proceso, con la matriz en el código | Un portal vulnerado no lee Finanzas aunque ejecute consultas propias. Lo no declarado se quita en cada migración | Una tabla nueva obliga a decidir quién la usa |
| 7 | La visibilidad se guarda en cada evento | Filtrar al leer dependía de que cada pantalla recordara hacerlo | Cambiar la política no reclasifica lo antiguo |
| 8 | El neto y el reparto se calculan sobre lo acumulado de la cuota | Redondear cada cobro por separado perdía o sumaba pesos | Distribuir bloquea la cuota un instante |
| 9 | Un solo registro en JSON por la salida del proceso | Docker lo rota. Sin agentes ni almacenes que no caben en un VPS de 4 GB | Buscar en el historial es manual |
| 10 | Alertas evaluadas por SOREN y un monitor externo pequeño, sin Prometheus ni Grafana | Consumirían más que la propia aplicación. Las métricas ya salen en su formato por si se agregan | Sin gráficos históricos |
| 11 | Las migraciones publicadas no cambian y solo agregan | La versión anterior puede seguir trabajando y se puede revertir la imagen | Quitar una columna toma dos versiones |
| 12 | La recuperación automática se limita a trabajos idempotentes | Repetir otra cosa podría duplicar un cobro o esconder una inconsistencia | Más casos llegan a una persona |
| 13 | El estilo del código no se reformatea con una herramienta | Reescribiría todos los archivos sin mejorar ninguno. ESLint revisa errores, no apariencia | La apariencia se cuida en la revisión |
