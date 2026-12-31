# Módulo portal

> Generado desde el código con `npm run docs:generar`. No se edita a mano; el control de auditoría detecta si se desvía.

Lo que ve el cliente: publicaciones, accesos y descargas. El lado del cliente es de solo lectura y corre con un usuario de base que no alcanza proyectos ni finanzas.

**Tablas que controla:** `portal_accesos`, `portal_acceso_proyectos`, `portal_sesiones`, `publicaciones`, `publicacion_documentos`

**Módulos que puede usar:** `nucleo`, `identidad`

**Reglas que protege:**

- Nada interno se publica solo: cada publicación es una copia de lo elegido.
- Un acceso abarca proyectos de un único cliente; la base también lo impide.
- Del enlace se guarda solo su huella.
- Revocación y vencimiento se comprueban en cada petición.

**Transacciones:** Publicar bloquea el proyecto y copia el contenido en una sola transacción.

## Operaciones

| Operación | Permisos | Errores | Eventos de auditoría | Al repetir |
|---|---|---|---|---|
| [publicar](#publicar) | `portal.publicar` | `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio` | `portal.publicar` | Cada vez publica una versión nueva; el cliente ve la última. |
| [retirarPublicacion](#retirarpublicacion) | `portal.publicar` | `sin_permiso`, `validacion`, `no_encontrado` | `portal.retirar` | Conserva la fecha del primer retiro. |
| [crearAcceso](#crearacceso) | `portal.publicar` | `sin_permiso`, `validacion`, `no_encontrado` | `portal.acceso_crear` | Cada vez crea un acceso distinto. |
| [revocarAcceso](#revocaracceso) | `portal.publicar` | `sin_permiso`, `validacion`, `no_encontrado` | `portal.acceso_revocar` | La segunda vez da no_encontrado. |
| [canjearAcceso](#canjearacceso) | Condición | `no_autenticado`, `demasiados_intentos` | `portal.ingresar` | Cada vez abre otra sesión. |
| [abrirDocumentoPublicado](#abrirdocumentopublicado) | Condición | `no_encontrado` | Ninguno | Segura: solo lee. |

### publicar

Publica una copia del avance, hitos, entregables y documentos elegidos.

- **Entrada:** Estado público, resumen, avance y contenido elegido.
- **Actor:** `portal.publicar`
- **Precondiciones:** Todo lo elegido sigue existiendo y es del proyecto. Los documentos no son comerciales ni financieros.
- **Resultado:** La publicación con su versión.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`, `regla_negocio`
- **Repetición:** Cada vez publica una versión nueva; el cliente ve la última.
- **Concurrencia:** Bloquea el proyecto: las versiones no se repiten.
- **Auditoría:** `portal.publicar`

### retirarPublicacion

Quita una publicación del portal.

- **Entrada:** Publicación.
- **Actor:** `portal.publicar`
- **Precondiciones:** El actor puede ver el proyecto.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`
- **Efectos secundarios:** Vuelve a verse la versión anterior que no esté retirada.
- **Repetición:** Conserva la fecha del primer retiro.
- **Concurrencia:** El resultado es el mismo en cualquier orden.
- **Auditoría:** `portal.retirar`

### crearAcceso

Crea el enlace de acceso de una persona del cliente.

- **Entrada:** Nombre, correo, días de vigencia y proyectos.
- **Actor:** `portal.publicar`
- **Precondiciones:** Los proyectos son de un mismo cliente y visibles para el actor.
- **Resultado:** El enlace, que se muestra una sola vez.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`
- **Repetición:** Cada vez crea un acceso distinto.
- **Concurrencia:** No compite con otras operaciones.
- **Auditoría:** `portal.acceso_crear`

### revocarAcceso

Corta un acceso y cierra sus sesiones.

- **Entrada:** Acceso.
- **Actor:** `portal.publicar`
- **Precondiciones:** Está vigente.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`
- **Efectos secundarios:** Una descarga ya iniciada termina; la siguiente se rechaza.
- **Repetición:** La segunda vez da no_encontrado.
- **Concurrencia:** El resultado es el mismo en cualquier orden.
- **Auditoría:** `portal.acceso_revocar`

### canjearAcceso

Cambia el enlace por una sesión del portal.

- **Entrada:** Enlace.
- **Actor:** Tener un enlace vigente.
- **Precondiciones:** No está revocado ni vencido. No se superó el límite de intentos.
- **Resultado:** Sesión de hasta 8 horas.
- **Errores:** `no_autenticado`, `demasiados_intentos`
- **Repetición:** Cada vez abre otra sesión.
- **Concurrencia:** No compite con otras operaciones.
- **Auditoría:** `portal.ingresar`

### abrirDocumentoPublicado

Entrega al cliente un archivo publicado.

- **Entrada:** Versión del documento.
- **Actor:** Sesión del portal con acceso al proyecto.
- **Precondiciones:** Está en la publicación vigente de un proyecto autorizado.
- **Resultado:** Datos del archivo y su contenido.
- **Errores:** `no_encontrado`
- **Repetición:** Segura: solo lee.
- **Concurrencia:** Solo lee.
- **Auditoría:** Ninguno
