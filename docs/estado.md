# Estado de la primera entrega

## Funciona

La interfaz son **tableros**: grupos plegables con color, celdas que se editan en su lugar, subelementos, sumas al pie, filtros, orden, columnas, agrupación, acciones en lote, exportación a CSV, Kanban y calendario. El detalle, la conversación y el historial de cada registro se abren a la derecha, sin salir de la tabla.

| Área | Incluye |
|---|---|
| Comercial | Clientes y contactos; oportunidades y tablero de licitaciones; seguimientos; presupuestos con versiones, impuestos, vigencia y cuotas; aprobación con documento; pérdida con motivo; panel |
| Adjudicación | Crea proyecto y cuotas previstas en una sola transacción; repetirla no duplica nada |
| Operaciones | Master con carpetas por estado en la barra lateral; un tablero por proyecto; plantillas con versión; fases, tareas, subtareas y dependencias; hitos; entregables con revisiones; equipo; calendario |
| Finanzas | Cuotas; cobros parciales y anulación; cobro en pesos de cuotas en UF; acuerdos de reparto con vigencia; liquidaciones y pagos; gastos, rendiciones y gastos fijos; flujo de caja derivado |
| Dirección | Indicadores con definición y enlace a sus registros; alertas; tareas generales; aprobaciones; actividad; supervisión de automatizaciones y de LIV |
| Documentos | Versiones, enlaces, almacenamiento en disco o S3, descarga autorizada |
| Portal | Publicación explícita, accesos revocables con vencimiento, documentos autorizados |
| Plataforma | Roles, API v1, propuestas, importación con conciliación, respaldos, despliegue en contenedores |

## Falta

**Antes de usar datos reales**
- Conciliar los registros de Monday y decidir cómo entran las cuotas y cobros históricos.
- Validar con ustedes las reglas marcadas como supuestos en [arquitectura.md](arquitectura.md).
- Instalar en el VPS, con DNS, certificados, bucket real, copia externa de respaldos y monitoreo.
- Segundo factor de autenticación y recuperación de clave por correo. Hoy un administrador crea las cuentas y entrega la clave.

**Tableros**
- Crear columnas propias, reordenarlas o cambiar su ancho.
- Compartir una vista: los filtros, el orden y las columnas visibles se recuerdan solo en cada navegador.
- Reordenar filas arrastrando y mover una tarea a otra fase con el ratón. La fase se cambia en su columna.
- Mencionar personas o adjuntar archivos en la conversación, y avisar de los comentarios nuevos.
- Cada tablero carga hasta 500 filas y avisa si hay más.

**Funciones pendientes**
- Documento de estado de pago para clientes, facturación electrónica y emisión del presupuesto en PDF.
- Consulta automática del valor de la UF; conversión entre dólares y pesos.
- Reversar un cobro ya distribuido; repetir gastos fijos automáticamente.
- Registro de horas y costos completos, sin los cuales no se informa rentabilidad.
- Envío de correos: las alertas y los enlaces del portal se ven en SOREN, no se envían.
- Visor IFC y subida directa al bucket de modelos muy pesados. Hoy el límite es de 50 MB por archivo; para más, un enlace.
- Límite de frecuencia en la API y credenciales de servicio restringidas a proyectos concretos.
- Usuario de base de datos con menos privilegios para el proceso del portal.
- Rediseñar las automatizaciones de Monday. Ninguna se copió.

## Verificado

- 49 pruebas automáticas sobre PostgreSQL real: permisos, aislamiento entre clientes y organizaciones, transacciones simultáneas, cálculos, idempotencia, API, importación y edición por celda.
- Instalación de producción en contenedores en un equipo de desarrollo, con HTTPS local y un emulador de S3: ingreso, flujo comercial completo, dos adjudicaciones simultáneas, cobro parcial, publicación, descarga por el cliente y revocación.
- Reinicio de todos los contenedores con los datos intactos, respaldo y restauración en una base nueva.
- 41 direcciones en escritorio y en celular (390 px) sin errores ni desbordes.
- Los tableros en navegador: edición por celda, lote, subtareas, filtros, Kanban, panel, diálogos con motivo y un colaborador sin acceso a Finanzas.
- El inventario real de tableros, cargado en una base temporal que después se eliminó.

## Sin verificar

- La instalación en contenedores con los tableros: su recorrido completo se hizo con la interfaz anterior.
- El VPS, los dominios, los certificados públicos y un proveedor S3 real.
- Monday en línea: solo se usaron los archivos entregados.
- La integración con LIV desde su lado.
- Rendimiento con muchos usuarios o datos.
- La letra en un equipo con Segoe UI: aquí solo se vio con Selawik, su sustituta de iguales medidas.
