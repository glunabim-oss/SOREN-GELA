# Estado

- **Implementada:** existe y está en uso en el código.
- **Verificada:** además, se comprobó con pruebas automáticas o un recorrido real.
- **Pendiente de configuración externa:** el código está listo, pero falta algo que SOREN no puede hacer solo: un servidor, un proveedor, una cuenta o una persona.

## Plataforma y operación

| Capacidad | Estado | Evidencia o qué falta |
|---|---|---|
| Correcciones H2 a H5 de 9a4dd15 | VERIFICADA | [Informe](correcciones-9a4dd15.md) |
| Usuario de base por proceso (H1) | VERIFICADA en contenedores; PENDIENTE DE CONFIGURACIÓN EXTERNA | Falta instalar en el VPS |
| Claves de archivos separadas (H1) | VERIFICADA con un S3 de prueba; PENDIENTE DE CONFIGURACIÓN EXTERNA | Faltan el bucket y sus dos credenciales |
| Contratos de módulos y operaciones | VERIFICADA | [Contratos](contratos/README.md); las pruebas fallan ante un desvío |
| API v1 y OpenAPI | VERIFICADA | [openapi.json](openapi.json). Falta probarla desde LIV |
| Correlación de punta a punta | VERIFICADA | [Trazabilidad](observabilidad.md) |
| Visibilidad de eventos por área | VERIFICADA | [Matriz](matriz-permisos.md) |
| Segundo factor de ingreso | VERIFICADA | Código del celular, códigos de respaldo y restablecimiento. Exigido por defecto. No cubre el portal, que entra por enlace, ni las credenciales de servicio. Falta probarlo con celulares reales |
| Registro técnico sin datos sensibles, con rotación | VERIFICADA | Falta observar su volumen con uso real |
| Métricas | VERIFICADA | Sin historia ni gráficos |
| Panel de soporte y diagnóstico saneado | VERIFICADA | `/soporte`, con un rol propio |
| Alertas internas | VERIFICADA; PENDIENTE DE CONFIGURACIÓN EXTERNA | Faltan canal, responsables y horarios |
| Monitor externo | VERIFICADA contra una instalación local; PENDIENTE DE CONFIGURACIÓN EXTERNA | Falta dónde instalarlo |
| Respaldo y verificación de restauración | VERIFICADA en contenedores; PENDIENTE DE CONFIGURACIÓN EXTERNA | Falta programarlos en el VPS |
| Copia fuera del VPS | IMPLEMENTADA; PENDIENTE DE CONFIGURACIÓN EXTERNA | Nunca se probó con un destino real |
| Versión única y declaración por cambio | VERIFICADA | [Versionado](versionado.md); GitHub rechaza un cambio sin declarar |
| Publicación de imagen, Release y manifiesto | VERIFICADA | Automática al integrar en `main`. La primera fue la 0.2.0, en su segundo intento: GitHub rechazó la subida del primero |
| Actualizar, volver y registrar | VERIFICADA en contenedores; PENDIENTE DE CONFIGURACIÓN EXTERNA | Con versión rota, migración fallida, cambio incompatible, artefacto alterado, interrupción y dos despliegues a la vez. Falta el VPS |
| Actualización automática en horario | VERIFICADA en contenedores; PENDIENTE DE CONFIGURACIÓN EXTERNA | El temporizador de systemd nunca ha corrido en un servidor |
| Aviso de versión nueva y borradores | VERIFICADA | En navegador. No cubre lo escrito en una celda o fila nueva de un tablero |
| Controles de código | VERIFICADA | `npm run auditar` y GitHub. CodeQL depende de que esté habilitado en el repositorio |
| Procedimientos | IMPLEMENTADA | [Diez](procedimientos/README.md). Falta un simulacro con las personas responsables |
| Objetivos de servicio | PENDIENTE DE CONFIGURACIÓN EXTERNA | Son [propuestas](observabilidad.md), sin medir |

## Áreas

La entrada es un **edificio** con un piso por departamento, y cada área tiene su vista propia: el río de Comercial, la obra de Operaciones, los cobros y el reparto de Finanzas y el recorrido del dinero de Dirección (VERIFICADAS). Los paneles anteriores siguen en «Indicadores». **Crear** reúne los doce ingresos de información. Los datos se trabajan también en **tableros**: grupos con color, celdas editables, subelementos, sumas, filtros, acciones en lote, columnas propias, vistas guardadas personales y del equipo, exportación a CSV, Kanban y calendario. Las columnas propias no están en la API para LIV ni en la búsqueda general. El detalle, la conversación y el historial se abren a la derecha.

| Área | Estado | Incluye |
|---|---|---|
| Comercial | VERIFICADA | Clientes y contactos; oportunidades y licitaciones; seguimientos; presupuestos con versiones, impuestos, vigencia y cuotas; aprobación con documento; pérdida con motivo; río para avanzar oportunidades arrastrando; panel |
| Adjudicación | VERIFICADA | Crea proyecto y cuotas previstas en una sola transacción; repetirla no duplica nada |
| Operaciones | VERIFICADA | Obra con avance de fase, término y responsable; ingreso directo de un proyecto en marcha; Master; un tablero por proyecto; plantillas con versión; fases, tareas, subtareas y dependencias; hitos; entregables con revisiones; equipo; calendario |
| Finanzas | VERIFICADA | Cobros y reparto a la vista; cuotas del presupuesto o agregadas; cobros parciales y anulación; cuotas en UF cobradas en pesos; acuerdos con vigencia; liquidaciones y pagos; gastos y rendiciones; flujo de caja derivado |
| Dirección | VERIFICADA | Recorrido del dinero; registro de ID; liquidaciones por proyecto; indicadores con definición y enlace a sus registros; alertas; tareas generales; aprobaciones; actividad; supervisión de automatizaciones y de LIV |
| Documentos | VERIFICADA | Versiones, enlaces, disco o S3, descarga autorizada |
| Portal | VERIFICADA | Publicación explícita, accesos revocables con vencimiento, documentos autorizados |
| Importación desde Monday | VERIFICADA con archivos sintéticos y el inventario entregado | Falta exportar y conciliar los registros |

## Pendientes para producción

**Decisiones de ustedes**
1. Responsables de soporte, de Finanzas y de Dirección para las alertas, con horario y canal.
2. Dónde corre el monitor externo y a dónde van las copias.
3. Los objetivos de disponibilidad, pérdida y recuperación.
4. Las reglas marcadas como supuestos en [arquitectura.md](arquitectura.md).
5. Cómo entran las cuotas y los cobros históricos de Monday.

**Configuración externa**
1. Proteger `main` y las etiquetas en GitHub: [pasos](versionado.md#antes-de-instalar-en-un-servidor).
2. VPS, cortafuegos, DNS y certificados.
3. Bucket con versionado y sus dos credenciales.
4. Copia externa cifrada de los respaldos y copia de `.env` fuera del VPS, en otro lugar: contiene la clave que protege los segundos factores.
5. Monitor externo, canal de avisos y un simulacro de recuperación completo.

**Desarrollo**
1. Recuperación de clave por correo. Hoy un administrador crea las cuentas y entrega la clave.
2. Límite de frecuencia en la API y credenciales de servicio restringidas a proyectos concretos.
3. Reverso de un cobro ya distribuido.
4. Prueba de carga y una prueba de intrusión hecha por un tercero.

## Funciones pendientes

- **De Monday:** estados de pago y avisos a personas.
- **Tableros:** elegir una vista inicial, reordenar filas arrastrando, ensanchar columnas, mezclar el orden de las propias con las de SOREN, fórmulas, menciones y avisos de comentarios. Cada tablero carga hasta 500 filas y avisa si hay más.
- Estado de pago para clientes, facturación electrónica y presupuesto en PDF.
- Consulta automática del valor de la UF; conversión entre dólares y pesos; repetir gastos fijos.
- Registro de horas y costos completos, sin los cuales no se informa rentabilidad.
- Envío de correos.
- Visor IFC y subida directa al bucket de modelos muy pesados. Hoy el límite es de 50 MB por archivo; para más, un enlace.
- Rediseñar las automatizaciones de Monday. Ninguna se copió.

## Sin verificar

- El VPS, los dominios, los certificados públicos, un proveedor S3 real y `rclone`.
- Monday en línea y la integración desde el lado de LIV.
- Rendimiento con muchos usuarios o datos.
- La letra en un equipo con Segoe UI: aquí solo se vio con Selawik, su sustituta de iguales medidas.
