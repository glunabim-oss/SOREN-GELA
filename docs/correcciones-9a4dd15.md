# Correcciones de la auditoría sobre 9a4dd15

Cada hallazgo se reprodujo primero con una prueba que fallaba y se cerró con un cambio que protege el comportamiento. Las pruebas de H2 a H5 están en `pruebas/arneses/hallazgos-9a4dd15.test.ts`; las de H1, en `pruebas/arneses/infraestructura.test.ts` y `pruebas/despliegue/instalar.sh`.

## H1. Credenciales administrativas compartidas · Cerrado en el código, pendiente de instalar

**Evidencia.** Gestión, portal, worker y migraciones usaban el usuario `soren`, administrador de PostgreSQL, y la misma clave de archivos. **Impacto:** un fallo en el portal público abría toda la base. **Prioridad:** alta.

**Cambio.** Cinco usuarios sin privilegios de administración. La matriz de `src/datos/roles.ts` se aplica en cada migración y quita lo que no declara. El portal lee solo lo publicado y no ve la auditoría; el worker no lee cuentas ni modifica negocio; gestión no borra hechos financieros. Cada proceso recibe solo su clave de archivos: gestión escribe, el portal solo lee y el worker no tiene ninguna. Con `ROLES_BD_OBLIGATORIOS`, si falta un usuario la instalación se detiene.

**Se comprueba** recorriendo todo el trabajo de cada proceso con su propio usuario e intentando lo prohibido. **Se cierra del todo** cuando el VPS se instale con una credencial del bucket por proceso.

## H2. Metadatos financieros visibles en la auditoría · Cerrado

**Evidencia.** Un colaborador sin acceso a Finanzas veía eventos de cuotas, propuestas y comprobantes en la actividad del proyecto. **Impacto:** fuga interna. **Prioridad:** alta.

**Cambio.** Cada evento guarda al crearse el permiso que exige (`src/dominio/auditoria.ts`), y una sola función filtra la actividad, el historial y el registro de Dirección. La migración 0003 clasifica lo ya registrado. Sin clasificación, solo lo ve un administrador.

## H3. Cobros multiproyecto mal atribuidos en caja · Cerrado

**Evidencia.** Un cobro que pagaba cuotas de dos proyectos aparecía completo en uno de ellos. **Impacto:** el resumen por proyecto era falso, aunque el total fuera correcto. **Prioridad:** alta.

**Cambio.** El flujo de caja tiene una fila por parte aplicada, con el importe y el proyecto de su cuota (migración 0004). El total no cambia. Anular el cobro queda registrado en todos los proyectos que tocaba.

## H4. Redondeo independiente de cobros parciales · Cerrado

**Evidencia.** Cada cobro parcial calculaba y repartía su neto por separado, y la suma podía diferir del neto pactado. **Impacto:** pesos que sobran o faltan a los participantes. **Prioridad:** alta.

**Cambio.** `netoDeParcial` y `repartirAcumulado` (`src/dominio/dinero.ts`) calculan lo que corresponde al total acumulado de la cuota y restan lo ya asignado. El último cobro cierra exacto. Distribuir bloquea el cobro y su cuota, así que dos distribuciones simultáneas también cuadran.

**No corrige** lo ya distribuido: esas filas no se modifican. Si hubiera diferencias antiguas, la comprobación «neto de cuota descuadrado» las muestra a Finanzas.

## H5. Cierre de proyecto y tareas sin coordinación · Cerrado

**Evidencia.** Una tarea creada mientras se cerraba el proyecto quedaba abierta en un proyecto terminado. **Impacto:** estados contradictorios, justo lo que se quería evitar de Monday. **Prioridad:** media.

**Cambio.** Toda escritura del plan verifica el estado del proyecto dentro de su transacción y con bloqueo compartido; el cierre toma el exclusivo. Uno espera al otro y ve su resultado.

## Encontrado durante este trabajo

| Hallazgo | Impacto | Corrección |
|---|---|---|
| El formulario de presupuestos repetía la fórmula del impuesto | La vista previa podía diferir de lo guardado | Usa las funciones del servidor; un control impide que vuelva |
| Un panel consultaba la base sin pasar por un módulo | Saltaba los límites de arquitectura | Casos de uso con permiso; un control impide que vuelva |
| El usuario de respaldo no podía leer una secuencia | El respaldo habría fallado en el VPS | Permiso agregado y copia real en el arnés |
| Con la base caída, las páginas mostraban un error en inglés | Confusión | Pantalla propia con código |
| Un formulario enviado antes de que cargara la página ponía sus campos en la dirección, también la clave de ingreso | La clave podía quedar en el historial o en un registro | Todos se envían por POST y el botón espera a que la página esté lista; un control impide que vuelva |
| «Reintentar» no recuperaba la página al volver la base | Había que recargar a mano | Vuelve a pedir la página |
| El monitor expandía un `*` de sus opciones como nombres de archivo | Podía enviar el token a una dirección ajena | Sin expansión, y solo HTTPS |
