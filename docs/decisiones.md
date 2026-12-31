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
| 14 | La versión y sus novedades se declaran en cada cambio, como en LIV. Sin robots que hagan commits | Una sola fuente, sin ciclos ni números que aparecen solos. `semver` calcula el siguiente | Dos cambios en paralelo deben ponerse de acuerdo en el número |
| 15 | Una imagen por commit, probada y publicada sin reconstruir; el servidor la instala por digest | Lo instalado es exactamente lo comprobado. Reemplaza a construir en el VPS | Depende de un registro externo para actualizar, no para funcionar |
| 16 | Actualiza un guion del servidor, no la aplicación | Dar Docker a la web equivale a darle el servidor completo | SOREN no tiene un botón «Actualizar» |
| 17 | Mantenimiento breve en vez de dos versiones a la vez | Duplicar los procesos no cabe con holgura en 4 GB y obliga a coordinar el worker | Unos segundos de espera al actualizar |
| 18 | Un fallo devuelve la imagen, nunca los datos | Restaurar un respaldo borraría trabajo real sin que nadie lo decidiera | Tras una migración incompatible hace falta una persona |
| 19 | Columnas propias en tres tablas tipadas, no en un campo JSON | La base sigue garantizando tipo, organización y referencias. Reemplaza a pedir desarrollo por cada dato nuevo | Un tipo de columna nuevo exige una migración |
| 20 | Una columna propia vale para todos los tableros de su tipo de registro | La empresa compara proyectos con los mismos datos | No se puede agregar una columna a un solo proyecto |
| 21 | Segundo factor con códigos temporales estándar (RFC 6238), exigido por defecto | Funciona sin Internet en el celular, sin proveedor ni costo por mensaje. Un SMS se puede desviar | Quien pierde el celular y sus códigos depende de otra persona |
| 22 | El secreto del factor se cifra con una clave que vive en `.env`, no en la base | Quien obtenga un respaldo no puede generar códigos | Si se pierde esa clave, todos deben activar el suyo otra vez |
| 23 | La sesión anota si presentó el factor y sin él no vale | Cubre carreras y sesiones abiertas por una versión anterior tras volver atrás | Al volver a una versión previa a la 0.3.0 el código deja de pedirse |
| 24 | Una vista guardada tiene dirección propia (`?v=`) y se elige en un menú | Se conserva al recargar, se comparte por enlace y no agrega otra fila de pestañas | Las del equipo no se ven hasta abrir el menú |
| 25 | Quien puede compartir vistas de un tablero puede cambiar cualquiera del equipo; con versión, no con bloqueo | Una vista no depende de que siga su autor | Dos cambios a la vez: el segundo debe repetirse |
