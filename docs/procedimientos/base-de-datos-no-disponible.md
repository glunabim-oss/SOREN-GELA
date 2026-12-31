# Base de datos no disponible

**Señales:** `/api/salud/vivo` responde 200 y `/api/salud/listo` responde 503. Las personas ven «SOREN no puede acceder a sus datos». Lo que intentaban guardar no se guardó, y el formulario conserva lo escrito.

## Confirmar

```bash
docker compose ps postgres && docker compose logs --tail 60 postgres
```

## Actuar

| Causa en el registro | Acción |
|---|---|
| Contenedor detenido | `docker compose up -d postgres`. SOREN se reconecta solo |
| «No space left on device» | [Disco lleno](disco-lleno.md). No reinicies antes de liberar espacio |
| «password authentication failed» | La clave de `.env` no coincide con la base: `docker compose up roles` las vuelve a aplicar |
| «too many connections for role» | Guarda los registros y reinicia una vez el proceso de ese usuario |
| «invalid page», «corrupt» o «could not read block» | **Detén todo** con `docker compose stop` y escala. No sigas escribiendo |

**No hagas:** borrar el volumen `datos`, ejecutar `docker compose down -v`, ni `pg_resetwal`.

**Después:** revisa en Soporte técnico que las comprobaciones de consistencia cuadren.

**Escalar si** hay señales de corrupción o no vuelve en 15 minutos.
