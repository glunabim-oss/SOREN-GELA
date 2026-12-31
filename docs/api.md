# API v1

Especificación OpenAPI 3.1: [openapi.json](openapi.json), también en `GET /api/v1/openapi.json`. Sale del código y las pruebas comparan con ella cada respuesta real.

Para LIV y otras integraciones. Usa los mismos casos de uso que la interfaz. SOREN no depende de ella para funcionar.

## Autenticación

Un administrador crea la credencial en Configuración → Credenciales. Se muestra una sola vez.

```
Authorization: Bearer soren_…
```

Alcances que puede tener un servicio: ver comercial, ver finanzas, ver proyectos, crear y actualizar tareas, y proponer cambios. **No puede** aprobar, adjudicar, registrar cobros, liquidar, publicar ni administrar, aunque se le quiera dar: el código lo rechaza.

## Consultas

| Ruta | Permiso |
|---|---|
| `GET /api/v1/yo` | Cualquiera |
| `GET /api/v1/clientes`, `/oportunidades` | Ver comercial |
| `GET /api/v1/proyectos`, `/proyectos/{id}`, `/proyectos/{id}/tareas` | Ver proyectos |
| `GET /api/v1/proyectos/{id}/cuotas`, `/proyectos/{id}/finanzas` | Ver finanzas |
| `GET /api/v1/propuestas/{id}` | Quien la creó, o Dirección |

Las listas de clientes, oportunidades y proyectos aceptan `q`, `estado` y `pagina`.

## Escrituras

Toda escritura exige la cabecera `Idempotency-Key`. Repetir la misma petición devuelve la primera respuesta sin repetir el efecto; reutilizar la clave con otro contenido responde 409.

| Ruta | Efecto |
|---|---|
| `POST /api/v1/proyectos/{id}/tareas` | Crea una tarea |
| `PATCH /api/v1/tareas/{id}` | Cambia su estado: `{"estado":"en_curso"}` |
| `POST /api/v1/propuestas` | Propone un cambio que una persona debe aprobar |

```json
{
  "tipo": "cuota.reprogramar",
  "datos": { "cuotaId": "…", "fechaPrevista": "2027-03-15", "motivo": "Se movió la entrega" },
  "justificacion": "La entrega final se reprogramó dos semanas"
}
```

Tipos admitidos: `tarea.crear`, `tarea.estado`, `tarea.actualizar` y `cuota.reprogramar`.

## Errores

```json
{ "error": { "codigo": "sin_permiso", "mensaje": "No tienes permiso para realizar esta acción.", "correlacion": "3f9a21bc-…" } }
```

`400` datos inválidos (con `campos`), `401` credencial inválida, `403` sin permiso, `404` no existe o no es visible, `409` conflicto, `422` regla de negocio, `5xx` fallo técnico. La lista completa está en el [catálogo](catalogo-errores.md).

Toda respuesta lleva `X-Correlacion`, el código para rastrearla con soporte. Quien llama puede enviar su propio identificador en `X-Solicitud`. Una respuesta repetida lleva `Idempotency-Replayed: true`.

## Compatibilidad

Dentro de v1 se pueden agregar campos y rutas, así que ignora los que no conozcas. Quitar, renombrar o cambiar el significado de algo exige una v2.
