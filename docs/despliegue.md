# Despliegue en el segundo VPS

Nada de esto se ha ejecutado todavía en un VPS; sí en contenedores en un equipo de desarrollo. No toca el servidor de LIV.

## Antes de empezar

- Un VPS con Ubuntu 24.04. Punto de partida: 2 vCPU, 4 GB de memoria y 40 GB de disco.
- Docker Engine con Compose 2.24 o posterior, `git`, `openssl`, y un cortafuegos que solo abra 22, 80 y 443.
- Un bucket privado compatible con S3, con versionado y **dos credenciales** limitadas a él:

| Credencial | Permisos |
|---|---|
| Gestión | Leer, escribir y borrar objetos; consultar el bucket |
| Portal | Leer objetos; consultar el bucket |

- Registros DNS `A` de `gestion.gela.cl` y `clientes.gela.cl` hacia la IP del VPS. Caddy obtiene los certificados cuando el DNS ya responde.

## Consumo

| Servicio | Límite de memoria | Medido en reposo |
|---|---|---|
| PostgreSQL | 1 GB | 66 MB |
| Gestión | 768 MB | 58 MB |
| Portal | 512 MB | 60 MB |
| Worker | 384 MB | 25 MB |
| Caddy | 128 MB | 17 MB |

Los límites suman 2,8 GB. La medición es de una instalación recién creada y sin carga: hay que repetirla con uso real. Compilar la imagen en el servidor usa memoria adicional; si no alcanza, constrúyela en otro equipo. Cada versión ocupa unos 440 MB de disco.

## Instalar

Clona el repositorio en `/opt/soren` y entra a `despliegue/`. Este guion crea `.env` y genera todas las claves internas sin mostrarlas:

```bash
./preparar-env.sh
```

Completa en `.env` los datos del bucket y vuelve a ejecutarlo para confirmar que no falta nada. Guarda una copia de `.env` en un gestor de contraseñas, fuera del VPS. Después:

```bash
./actualizar.sh
```

```bash
docker compose run --rm --no-deps migrar node dist/crear-admin.mjs "GELA" correo@gela.cl "Nombre Apellido"
```

El último comando muestra una clave inicial que se cambia en el primer ingreso. Comprueba el servicio:

```bash
curl https://gestion.gela.cl/api/salud
```

Luego programa los [respaldos](respaldo-y-recuperacion.md) e instala el [monitor externo](observabilidad.md) fuera del VPS.

## Usuarios de la base

`roles` los crea y `migrar` les da exactamente lo que declara `src/datos/roles.ts`. Para rotar una clave, vacíala en `.env`, ejecuta `./preparar-env.sh` y `docker compose up -d`. La excepción es `POSTGRES_PASSWORD`, que además hay que cambiar en la base antes. Una instalación anterior, con un solo usuario, se convierte sola en la siguiente actualización.

## Actualizar

```bash
git fetch --tags && ./actualizar.sh origin/main
```

Exige un directorio sin cambios y espacio en disco, respalda y verifica el archivo, construye una imagen con la fecha y el commit, migra y espera a que todo responda. Si algo falla se detiene y dice cómo volver; no lo intenta de nuevo por su cuenta. Si cambias `SUBIDA_MAXIMA_MB`, también hay que ejecutarlo.

## Revertir

```bash
./revertir.sh
```

Cambia la imagen, **no la base**. Antes comprueba si alguna migración posterior impide trabajar a la versión anterior y, si es así, se detiene. Ver [Despliegue fallido](procedimientos/despliegue-fallido.md).

### Reglas para las migraciones

- Una migración registrada no se modifica; se escribe otra. `npm run db:registrar` guarda su huella y la auditoría detecta cambios.
- Solo agregan. Quitar o renombrar algo toma dos versiones: primero el código deja de usarlo y después se quita.
- Si no hay alternativa, la migración empieza con `-- incompatible: motivo`. Con eso, `revertir.sh` se niega y obliga a decidir una restauración.

## Ambientes

| Ambiente | Datos | Cómo |
|---|---|---|
| Desarrollo | Ficticios | `npm run dev` y `compose.dev.yml` |
| Revisión | De prueba o importados para conciliar | El mismo `compose.yml`, con otro `.env`, base, bucket, claves y dominio, y `AMBIENTE=revision`. La interfaz lo avisa siempre |
| Producción | Reales | `AMBIENTE=produccion` |

Lo ideal es que revisión viva en otro servidor. Si comparte el VPS, usa otra carpeta y otros puertos (`PUERTO_HTTP`, `PUERTO_HTTPS`), define `COMPOSE_PROJECT_NAME=soren-revision` antes de cada guion y suma su memoria. Nunca apuntes revisión a la base, el bucket o las claves de producción.
