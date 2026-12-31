# Arquitectura

Un monolito modular en TypeScript: Next.js para la web y la API, PostgreSQL para los datos, y un proceso aparte para las automatizaciones. No usa Redis ni buscador externo: la cola de trabajos vive en PostgreSQL.

```
navegador ─┐                        ┌─ src/modulos ─→ src/datos ─→ PostgreSQL
           ├→ src/app ─→ src/web ───┤     │   └────→ src/integraciones ─→ archivos, avisos
LIV (API) ─┘     └─→ src/ui         │     └────────→ src/dominio (reglas puras)
                                    │
           src/trabajos (worker) ───┘   src/contratos y src/observabilidad envuelven cada operación
```

| Carpeta | Responsabilidad | Puede usar |
|---|---|---|
| `src/dominio` | Reglas puras: dinero, códigos, estados, permisos, errores | Nada |
| `src/contratos` | Contrato de cada operación, ficha de cada módulo y API pública | dominio, observabilidad |
| `src/observabilidad` | Correlación, registro técnico, métricas y clasificación de fallos | dominio |
| `src/modulos` | Casos de uso. Aquí se autoriza, se valida, se abre la transacción y se audita | Todo lo anterior, datos, integraciones |
| `src/datos` | Esquema, migraciones, conexión y privilegios por proceso | dominio, observabilidad |
| `src/integraciones` | Adaptadores: archivos (disco o S3) y avisos | dominio, observabilidad |
| `src/web` | Sesión, acciones de servidor y entrada común de la API | módulos, dominio |
| `src/app`, `src/ui` | Páginas, rutas y componentes | web, módulos, dominio |
| `src/trabajos` | Proceso de automatización | módulos, datos, observabilidad |
| `src/comandos` | Órdenes de instalación y mantenimiento | módulos, datos, dominio, observabilidad |
| `src/base` | Utilidades sin negocio, cada una con un propósito concreto | Nada |

La interfaz, la API y las automatizaciones llaman a los mismos casos de uso. Ninguna página ni ruta calcula importes, decide permisos o consulta la base. `npm run auditar` comprueba esta tabla, los ciclos y qué módulo escribe en cada tabla.

## Módulos

Cada módulo tiene una [ficha de contrato](contratos/README.md) con su responsabilidad, tablas, dependencias, reglas y transacciones, y una matriz de sus operaciones. Un módulo solo escribe en sus tablas; las excepciones están declaradas con su motivo. La principal es la adjudicación, que crea en una sola transacción el proyecto, su plan y sus cuotas.

## Procesos

| Proceso | Atiende | Usuario de base | Archivos |
|---|---|---|---|
| gestion | Interfaz interna y API | `soren_gestion` | Lee y escribe |
| portal | Portal del cliente | `soren_portal`: solo lo publicado | Lee |
| worker | Alertas, limpieza y supervisión | `soren_worker`: no modifica negocio | Sin acceso |
| migrar | Solo al instalar | `soren_migraciones`: dueño de las tablas | Sin acceso |
| respaldos | Guion del servidor | `soren_respaldo`: solo lee | Sin acceso |

## Decisiones

El [registro de decisiones](decisiones.md) explica cada una y el costo que acepta. Las que dan forma al negocio:

| Decisión | Motivo |
|---|---|
| Un proyecto es una sola fila | El Master, la ficha, Finanzas, Dirección y el portal la consultan. No hay copias de su estado que sincronizar. |
| Cuatro estados separados | Estado general, fase técnica, avance de tareas y situación financiera nunca comparten campo. Los dos últimos se calculan. |
| Reglas críticas también en la base | Unicidad de código, un proyecto por oportunidad, presupuesto aprobado y cobro inmutables, y auditoría que no admite edición. Un error de programación no puede saltárselas. |
| El portal lee instantáneas | Publicar copia lo elegido. Un cambio interno posterior no llega al cliente hasta publicar de nuevo. |
| Portal y gestión en procesos distintos | La misma imagen atiende solo rutas internas o solo rutas del portal, según `SUPERFICIE`. |
| Las propuestas reemplazan la autonomía | Un servicio propone y una persona aprueba. Al aprobar se ejecuta el caso de uso normal, con los permisos de quien aprueba. |

## El edificio y las escenas

La entrada es un edificio con un piso por departamento, y al entrar a uno los pisos pasan a ser el menú. Cada área tiene su vista propia y, al lado, sus tableros. Son otra forma de ver y accionar los mismos registros, no otra fuente:

| Área | Vista propia | Caso de uso |
|---|---|---|
| Comercial | Río: cada oportunidad es una burbuja que avanza hasta «Ganado» o «Perdido» | `rioComercial` |
| Operaciones | Obra: cada proyecto es una torre y cada fase, un nivel | `proyectosEnObra` |
| Finanzas | Lo cobrado, las cuotas pendientes y el reparto entre participantes | `cobrosYReparto` |
| Dirección | El dinero desde la propuesta hasta el reparto, un resumen por área y lo que no cuadra | `flujoDelDinero`, `paneles` |

- `src/modulos/panorama.ts` resume las áreas que la persona puede leer. Un área sin permiso no se consulta ni viaja al navegador. Solo lee.
- `proyectosEnObra` (Operaciones) entrega proyectos abiertos con el avance de cada fase según sus tareas principales. Un proyecto tiene atraso si tiene tareas atrasadas o pasó su término; uno congelado, nunca.
- `rioComercial` (Comercial) entrega las oportunidades abiertas con su presupuesto vigente (el aprobado o, si no hay, la última versión) y su último próximo paso. El tamaño compara montos de una misma moneda; no hay conversión ni suma entre monedas.
- Arrastrar una burbuja usa las mismas transiciones que la tabla: la interfaz solo ofrece las permitidas y el servidor las vuelve a comprobar. Pasar un borrador a «Propuesta enviada» marca ese presupuesto como enviado, y se confirma antes. «Ganada» abre la adjudicación y exige presupuesto aprobado. Con teclado o con el dedo se avanza desde la ficha.
- Pasar de fase, terminar y cambiar responsable usan los mismos casos de uso que la tabla.
- `flujoDelDinero` compara todas las etapas en neto, sin impuesto: lo cobrado se lleva a neto en la proporción de su cuota. Las proporciones (`valor`, `razon`) solo sirven para dibujar; los importes viajan ya formateados desde el servidor.
- `liquidacionesPorProyecto` y `registroDeCodigos` arman los tableros «Liquidaciones por proyecto» y «Registro de ID» de Dirección.
- Finanzas y Dirección dibujan la moneda con más movimiento y muestran las demás aparte. Nunca se suman.
- `src/ui/escena/` tiene las ilustraciones y las piezas del dibujo; `src/ui/edificio/`, el río y la obra. Los nombres y botones son HTML, así que funcionan con teclado y lector de pantalla. Con «reducir movimiento» no hay animaciones.

## Ingresar información

«Crear» reúne los doce ingresos de `src/ui/crear.ts`, cada uno con el permiso que exige. Cada formulario tiene su dirección (`/crear/pago`) y se abre al costado de la pantalla en que se está; con la dirección directa, se abre como página. Llaman a los mismos casos de uso que los tableros.

Un proyecto nace al adjudicar un presupuesto. `crearProyecto` ingresa además uno que ya está en marcha: usa la misma reserva de ID, por lo que rechaza uno repetido, y no crea cuotas. Las suyas se agregan con `crearCuota`, y en Dirección figuran como «Sin propuesta».

## Tableros

La interfaz toma de Monday la forma de trabajar, no la forma de guardar. Un tablero es una vista sobre las tablas relacionales:

- `src/ui/tablero/definiciones.ts` declara cada tablero: columnas, grupos y qué se edita. Las filas salen de los módulos, ya autorizadas.
- `src/modulos/tableros.ts` relaciona cada celda editable con su caso de uso. Lo que no figura ahí se rechaza en el servidor, y lo calculado (situación de una cuota, cobrado, pendiente) no figura.
- Una celda guarda solo su campo, así dos personas pueden editar la misma fila sin pisarse.
- Los cambios que exigen un dato (motivo, fecha, comprobante) lo piden antes de guardar. «Ganada» solo se alcanza adjudicando.
- Las columnas propias (`src/modulos/columnas.ts`) se suman a las de SOREN al armar el tablero. Se editan por la misma acción que cualquier celda y nada las usa para calcular.
- `comentarios` tiene una clave foránea por tipo de registro y la base exige exactamente una. Leer o escribir exige acceso al registro.

## Permisos

Cada persona tiene uno o más roles: Administrador, Dirección, Comercial, Finanzas, Operaciones, Colaborador o Soporte. El detalle está en la [matriz de permisos](matriz-permisos.md) y se ve en Configuración. Soporte ve el estado técnico y nada del negocio. Un Colaborador solo ve los proyectos donde está en el equipo, y nunca Finanzas. Un registro ajeno responde «no existe», para no revelar que está ahí.

Toda escritura registra al actor: persona, servicio (LIV), automatización o cliente del portal.

## Seguridad

- Claves con scrypt. Los tokens de sesión, portal y servicio se guardan solo como resumen SHA-256.
- Segundo factor con códigos temporales. Entre la clave y el código no hay sesión: existe un ingreso pendiente de 10 minutos que no da acceso a nada. Cinco códigos equivocados bloquean por 15 minutos.
- Cookies `HttpOnly`, `SameSite=Lax` y, con HTTPS, `Secure` con prefijo `__Host-`: la del portal no sirve en gestión ni al revés.
- Límite de intentos de ingreso, política de contenido con nonce y comprobación de origen en escrituras con cookie.
- Cada proceso tiene su propio usuario de base y su propia clave de archivos.
- Archivos siempre privados. Cada descarga comprueba el permiso y se entrega como adjunto.

## Identidad visual

SOREN usa el formato GELA, igual que LIV y sin depender de sus archivos ni de su servidor. Ver [identidad-visual.md](identidad-visual.md).

## Hechos, supuestos y pendientes

**Comprobado en la auditoría entregada:** códigos repetidos, estados contradictorios entre Master y carpetas, montos previstos en columnas de recibido, y automatizaciones con referencias ausentes. Cada punto tiene una regla o una restricción que lo impide aquí.

**Supuestos de esta entrega, reversibles:**
- Cada oportunidad da origen a un solo proyecto.
- El impuesto por defecto es 19 % y se puede cambiar por presupuesto.
- El reparto se calcula sobre el neto cobrado, no sobre el total con impuesto, y sobre lo acumulado de cada cuota.
- Rige el acuerdo de reparto vigente en la fecha del cobro.
- Las series de códigos continúan después de 0167, 002E y 004M, los últimos visibles en el inventario.

**Por verificar con ustedes:** el significado de las fórmulas de porcentaje de Monday, los acuerdos de reparto reales, los plazos de las plantillas y las fases exactas por tipo de servicio. Las plantillas de la demostración son ejemplos.
