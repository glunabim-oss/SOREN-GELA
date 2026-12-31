# Despliegue en el segundo VPS

Nada de esto se ha ejecutado todavía en un VPS. No toca el servidor de LIV.

## Antes de empezar

- Un VPS con Ubuntu 24.04, 2 vCPU y 4 GB de memoria como punto de partida (estimación, sin prueba de carga).
- Docker Engine con Compose, y un cortafuegos que solo abra 22, 80 y 443.
- Un bucket privado compatible con S3, con versionado, y una credencial limitada a ese bucket.
- Registros DNS `A` de `gestion.gela.cl` y `clientes.gela.cl` hacia la IP del VPS. Caddy obtiene los certificados cuando el DNS ya responde.

## Instalar

Clona el repositorio en el servidor y entra a `despliegue/`.

```bash
cp .env.example .env && chmod 600 .env
```

Completa `.env`. Para la clave de la base:

```bash
openssl rand -hex 32
```

```bash
docker compose build && docker compose up -d
```

```bash
docker compose exec gestion node dist/crear-admin.mjs "GELA" correo@gela.cl "Nombre Apellido"
```

El último comando muestra una clave inicial que se cambia en el primer ingreso. Comprueba el servicio:

```bash
curl https://gestion.gela.cl/api/salud
```

Responde 200 si la base y el almacenamiento funcionan, y 503 si alguno falla. Conviene vigilarla desde un monitor externo.

## Actualizar

```bash
./respaldar.sh && git pull && docker compose build && docker compose up -d
```

Las migraciones corren solas antes de que arranque la aplicación. Si cambias `SUBIDA_MAXIMA_MB`, hay que reconstruir la imagen.

## Respaldos

`respaldar.sh` guarda la base en `despliegue/respaldos/`, comprueba que el archivo se pueda leer y conserva los últimos 30. Un respaldo en el mismo VPS no protege de perder el VPS: configura `rclone` y define `RESPALDO_REMOTO`. Ejemplo para `crontab -e`:

```
17 3 * * * RESPALDO_REMOTO=copias:soren /opt/soren/despliegue/respaldar.sh >> /var/log/soren-respaldo.log 2>&1
```

Los documentos están en el bucket, no en estos respaldos. Su protección es el versionado del bucket y, si el proveedor lo permite, una copia en otra región.

## Restaurar

La restauración va siempre a una base nueva y muestra cantidades para comparar:

```bash
./restaurar.sh respaldos/soren-AAAAMMDDTHHMMSSZ.dump
```

Para ponerla en uso, detén la aplicación, intercambia los nombres y vuelve a arrancar:

```bash
docker compose stop gestion portal worker
```

```bash
docker compose exec postgres psql -U soren -d postgres -c 'alter database soren rename to soren_anterior' -c 'alter database soren_restaurada rename to soren'
```

```bash
docker compose start gestion portal worker
```

Ensaya la restauración al menos una vez por trimestre.
