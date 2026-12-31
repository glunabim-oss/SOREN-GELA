# Módulo documentos

> Generado desde el código con `npm run docs:generar`. No se edita a mano; el control de auditoría detecta si se desvía.

Registro, versiones y descarga autorizada de archivos. Es el único módulo interno que usa el adaptador de almacenamiento.

**Tablas que controla:** `documentos`, `documento_versiones`

**Módulos que puede usar:** `nucleo`, `comercial`

**Reglas que protege:**

- El ámbito decide quién lo ve; participar en el proyecto no da acceso a un respaldo financiero.
- La autorización se comprueba en cada descarga.
- Una versión no se reemplaza: se agrega otra.

**Transacciones:** El archivo se guarda antes que el registro. Si el registro falla, el archivo se borra; si ese borrado falla, queda un archivo sin registro, que no es visible para nadie.

## Operaciones

| Operación | Permisos | Errores | Eventos de auditoría | Al repetir |
|---|---|---|---|---|
| [subirArchivo](#subirarchivo) | Condición | `sin_permiso`, `validacion`, `no_encontrado` | `documento.subir` | Cada vez agrega un documento o una versión. |
| [vincularEnlace](#vincularenlace) | Condición | `sin_permiso`, `validacion`, `no_encontrado` | `documento.vincular` | Repetirla crea otro registro. La API lo evita con Idempotency-Key; la interfaz desactiva el botón mientras envía. |
| [archivarDocumento](#archivardocumento) | Condición | `sin_permiso`, `validacion`, `no_encontrado` | `documento.archivar` | La segunda vez da no_encontrado. |
| [abrirVersion](#abrirversion) | Condición | `no_encontrado` | Ninguno | Segura: solo lee. |

### subirArchivo

Guarda un archivo como documento nuevo o como versión siguiente.

- **Entrada:** Archivo; título, categoría, ámbito y destino si es nuevo.
- **Actor:** Según el ámbito: documentos.editar en el proyecto, comercial.editar en Comercial o finanzas.editar en Finanzas. Solo personas.
- **Precondiciones:** El archivo no está vacío ni supera el máximo. El documento existente no es un enlace.
- **Resultado:** Documento y versión.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`
- **Repetición:** Cada vez agrega un documento o una versión.
- **Concurrencia:** Bloquea el documento: los números de versión no se repiten.
- **Auditoría:** `documento.subir`

### vincularEnlace

Registra un enlace externo.

- **Entrada:** Dirección https, título, categoría, ámbito y destino.
- **Actor:** Según el ámbito: documentos.editar en el proyecto, comercial.editar en Comercial o finanzas.editar en Finanzas. Solo personas.
- **Precondiciones:** La dirección comienza con https.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`
- **Repetición:** Repetirla crea otro registro. La API lo evita con Idempotency-Key; la interfaz desactiva el botón mientras envía.
- **Concurrencia:** No compite con otras operaciones.
- **Auditoría:** `documento.vincular`

### archivarDocumento

Saca un documento de las listas sin borrar sus archivos.

- **Entrada:** Documento.
- **Actor:** Según el ámbito: documentos.editar en el proyecto, comercial.editar en Comercial o finanzas.editar en Finanzas. Solo personas.
- **Precondiciones:** Está vigente y el actor puede verlo.
- **Resultado:** Sin contenido.
- **Errores:** `sin_permiso`, `validacion`, `no_encontrado`
- **Repetición:** La segunda vez da no_encontrado.
- **Concurrencia:** El resultado es el mismo en cualquier orden.
- **Auditoría:** `documento.archivar`

### abrirVersion

Autoriza y entrega un archivo.

- **Entrada:** Versión.
- **Actor:** Poder ver el documento según su ámbito.
- **Precondiciones:** El documento no está archivado.
- **Resultado:** Datos del archivo y su contenido.
- **Errores:** `no_encontrado`
- **Repetición:** Segura: solo lee.
- **Concurrencia:** Solo lee.
- **Auditoría:** Ninguno
