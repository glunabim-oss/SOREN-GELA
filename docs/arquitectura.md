# Arquitectura

Un monolito modular en TypeScript: Next.js para la web y la API, PostgreSQL para los datos, y un proceso aparte para las automatizaciones. No usa Redis ni buscador externo: la cola de trabajos vive en PostgreSQL.

```
src/dominio        Reglas puras: dinero, códigos, estados, permisos. Sin base de datos.
src/modulos        Casos de uso por área. Aquí se autoriza, se valida, se abre la transacción y se audita.
src/datos          Esquema, migraciones y conexión.
src/integraciones  Almacenamiento de archivos (disco o S3).
src/web            Sesión, acciones de servidor y entrada común de la API.
src/app, src/ui    Páginas y componentes.
src/trabajos       Proceso de automatización.
src/comandos       Migrar, crear administrador, importar y cargar la demostración.
```

La interfaz, la API y las automatizaciones llaman a los mismos casos de uso. Ninguna página ni ruta calcula importes o decide permisos por su cuenta.

## Decisiones

| Decisión | Motivo |
|---|---|
| Un proyecto es una sola fila | El Master, la ficha, Finanzas, Dirección y el portal la consultan. No hay copias de su estado que sincronizar. |
| Cuatro estados separados | Estado general, fase técnica, avance de tareas y situación financiera nunca comparten campo. Los dos últimos se calculan. |
| Reglas críticas también en la base | Unicidad de código, un proyecto por oportunidad, presupuesto aprobado y cobro inmutables, y auditoría que no admite edición. Un error de programación no puede saltárselas. |
| El portal lee instantáneas | Publicar copia lo elegido. Un cambio interno posterior no llega al cliente hasta publicar de nuevo. |
| Portal y gestión en procesos distintos | La misma imagen atiende solo rutas internas o solo rutas del portal, según `SUPERFICIE`. |
| Las propuestas reemplazan la autonomía | Un servicio propone y una persona aprueba. Al aprobar se ejecuta el caso de uso normal, con los permisos de quien aprueba. |

## Tableros

La interfaz toma de Monday la forma de trabajar, no la forma de guardar. Un tablero es una vista sobre las tablas relacionales:

- `src/ui/tablero/definiciones.ts` declara cada tablero: columnas, grupos y qué se edita. Las filas salen de los módulos, ya autorizadas.
- `src/modulos/tableros.ts` relaciona cada celda editable con su caso de uso. Lo que no figura ahí se rechaza en el servidor, y lo calculado (situación de una cuota, cobrado, pendiente) no figura.
- Una celda guarda solo su campo, así dos personas pueden editar la misma fila sin pisarse.
- Los cambios que exigen un dato (motivo, fecha, comprobante) lo piden antes de guardar. «Ganada» solo se alcanza adjudicando.
- `comentarios` tiene una clave foránea por tipo de registro y la base exige exactamente una. Leer o escribir exige acceso al registro.

## Permisos

Cada persona tiene uno o más roles: Administrador, Dirección, Comercial, Finanzas, Operaciones o Colaborador. El detalle está en `src/dominio/permisos.ts` y se ve en Configuración. Un Colaborador solo ve los proyectos donde está en el equipo, y nunca Finanzas. Un registro ajeno responde «no existe», para no revelar que está ahí.

Toda escritura registra al actor: persona, servicio (LIV), automatización o cliente del portal.

## Seguridad

- Claves con scrypt. Los tokens de sesión, portal y servicio se guardan solo como resumen SHA-256.
- Cookies `HttpOnly`, `SameSite=Lax` y, con HTTPS, `Secure` con prefijo `__Host-`: la del portal no sirve en gestión ni al revés.
- Límite de intentos de ingreso, política de contenido con nonce y comprobación de origen en escrituras con cookie.
- Archivos siempre privados. Cada descarga comprueba el permiso y se entrega como adjunto.

## Identidad visual

SOREN usa el formato GELA Engineering Lab, el mismo de LIV: fondo claro, el marino `#002047` y el cian `#03b3fe` del logo, botones con degradado azul y hojas blancas redondeadas con sombra suave. Reemplaza al verde oscuro del encargo inicial.

- Los colores, medidas y letra están en las variables de `:root`, en `src/app/globals.css`. Los valores vienen de `ui/cara.css` de LIV; si GELA cambia, hay que cambiarlos en los dos repositorios.
- `src/ui/marca/` guarda copias del logo (`gela.svg`), del plano de fondo y de la letra Selawik, que se usa donde no hay Segoe UI (licencia OFL 1.1, en `selawik-LICENCIA.txt`). SOREN no pide nada a LIV ni a internet para pintarse.
- `nombre-soren.svg` son trazos de Josefin Sans (OFL 1.1) con el mismo grosor y degradado que el nombre de LIV. El icono es una S con el corte y la pieza cian del logo.

## Hechos, supuestos y pendientes

**Comprobado en la auditoría entregada:** códigos repetidos, estados contradictorios entre Master y carpetas, montos previstos en columnas de recibido, y automatizaciones con referencias ausentes. Cada punto tiene una regla o una restricción que lo impide aquí.

**Supuestos de esta entrega, reversibles:**
- Cada oportunidad da origen a un solo proyecto.
- El impuesto por defecto es 19 % y se puede cambiar por presupuesto.
- El reparto se calcula sobre el neto cobrado, no sobre el total con impuesto.
- Rige el acuerdo de reparto vigente en la fecha del cobro.
- Las series de códigos continúan después de 0167, 002E y 004M, los últimos visibles en el inventario.

**Por verificar con ustedes:** el significado de las fórmulas de porcentaje de Monday, los acuerdos de reparto reales, los plazos de las plantillas y las fases exactas por tipo de servicio. Las plantillas de la demostración son ejemplos.
