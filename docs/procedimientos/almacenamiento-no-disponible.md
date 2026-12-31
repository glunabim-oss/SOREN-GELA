# Almacenamiento no disponible

**Señales:** `/api/salud` responde 503 y `/api/salud/listo`, 200. Subir o descargar archivos falla; todo lo demás funciona. **No reinicies SOREN:** no es la causa.

## Confirmar

En Soporte técnico, «Almacenamiento» figura sin respuesta. El registro dice si fue conexión o permiso:

```bash
docker compose logs --since 15m --no-log-prefix gestion portal | grep almacen
```

## Actuar

| Causa | Acción |
|---|---|
| `ECONNREFUSED`, `ETIMEDOUT` o 5xx | Revisa la página de estado del proveedor y espera. SOREN vuelve solo |
| `AccessDenied`, `InvalidAccessKeyId`, `SignatureDoesNotMatch` | La credencial venció o cambió. Actualiza en `.env` la del proceso afectado y ejecuta `docker compose up -d gestion portal` |
| `NoSuchBucket` | Alguien cambió o borró el bucket: escala de inmediato |
| Falla un solo archivo (`archivo_ausente`) | El registro existe y el objeto no. Recupéralo desde las versiones del bucket |

**No hagas:** cambiar `ALMACEN` a `disco` para salir del paso (los archivos quedarían repartidos en dos lugares), ni dar al portal la credencial de gestión.

**Escalar si** dura más de una hora o falta más de un archivo.
