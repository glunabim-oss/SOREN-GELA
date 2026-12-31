# Despliegue en el segundo VPS

Nada de esto se ha ejecutado todavía en un VPS; sí en contenedores en un equipo de desarrollo. No toca el servidor de LIV.

## Antes de empezar

- Un VPS con Ubuntu 24.04. Punto de partida: 2 vCPU, 4 GB de memoria y 40 GB de disco.
- Docker Engine con Compose 2.24 o posterior, `git`, `jq`, `curl`, `openssl`, y un cortafuegos que solo abra 22, 80 y 443.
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

Los límites suman 2,8 GB. La medición es de una instalación recién creada y sin carga: hay que repetirla con uso real. El servidor no compila: descarga la imagen ya probada. Cada versión ocupa unos 440 MB de disco.

## Instalar

Requiere al menos una [versión publicada](versionado.md#publicar). Clona el repositorio en `/opt/soren` y entra a `despliegue/`. Este guion crea `.env` y genera todas las claves internas sin mostrarlas:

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

El último comando muestra una clave inicial que se cambia en el primer ingreso. Después SOREN pide asociar un celular y entrega diez códigos de respaldo: guárdalos fuera del celular. Crea pronto una segunda cuenta que administre, para que alguien pueda restablecer a la otra. Comprueba el servicio:

```bash
curl https://gestion.gela.cl/api/salud
```

Luego programa los [respaldos](respaldo-y-recuperacion.md) e instala el [monitor externo](observabilidad.md) fuera del VPS.

## Usuarios de la base

`roles` los crea y `migrar` les da exactamente lo que declara `src/datos/roles.ts`. Para rotar una clave, vacíala en `.env`, ejecuta `./preparar-env.sh` y `docker compose up -d`. La excepción es `POSTGRES_PASSWORD`, que además hay que cambiar en la base antes. Una instalación anterior, con un solo usuario, se convierte sola en la siguiente actualización.

## Actualizar

Lo hace un proceso del servidor, fuera de SOREN. La aplicación y el portal no tienen acceso a Docker ni a claves de administración: solo muestran lo que ese proceso informa.

```bash
./actualizar.sh
```

Instala la última versión publicada; con un número, esa. **No construye:** descarga por digest la imagen que se probó en GitHub.

| Paso | Qué ocurre | Si falla |
|---|---|---|
| `preparando` | Comprueba el manifiesto, que el commit esté en `main`, la imagen, el disco y que no haya cambios locales. Respalda y verifica el archivo. El worker termina su trabajo y se detiene | No se cambió nada: `fallida` |
| `migrando` | Aplica las migraciones en una transacción, con la versión anterior atendiendo. Si una tabla está ocupada más de 10 segundos, desiste | La base queda como estaba: `revertida` |
| `verificando` | Cambia gestión, portal y worker. Exige que los tres informen la versión nueva y que respondan el ingreso y el portal | Vuelve a la imagen anterior: `revertida` |
| `instalada` | Guarda cuál era la anterior | |

**Interrupción:** hay unos segundos en que gestión y portal se reemplazan. Caddy retiene las solicitudes hasta 25 segundos y el proceso anterior termina las suyas. En el arnés no se perdió ninguna, pero no es una promesa de interrupción cero: una descarga larga o una carga alta podrían notarlo.

**Un despliegue a la vez.** Mientras tanto, otro intento o un respaldo programado se niegan a empezar. Desde que empieza a migrar, cerrar la sesión SSH o detener el servicio no lo interrumpe.

### Automático o manual

`ACTUALIZACION=manual` es el valor inicial: solo avisa en Soporte técnico. Con `automatica`, instala dentro de `ACTUALIZACION_HORARIO`, hora de Chile. Para que consulte cada 15 minutos:

```bash
sudo cp systemd/soren-entregas.* /etc/systemd/system/ && sudo systemctl daemon-reload && sudo systemctl enable --now soren-entregas.timer
```

El modo automático nunca hace la primera instalación, no instala lo que pide ventana, no insiste con una versión que falló al migrar o verificar, y abandona tras tres tropiezos antes de migrar. Una persona sí puede reintentar.

### Con ventana

Si una entrega no permite volver atrás, `actualizar.sh` se detiene y dice por qué. Avisa a las personas y ejecuta:

```bash
./actualizar.sh --ventana
```

SOREN se detiene **antes** del respaldo, así que ese respaldo queda completo.

### Historial

Cada paso queda en Soporte técnico y en `.estado/historial.jsonl`, que funciona aunque la base no responda. Incluye versión anterior y candidata, commit, digest, migraciones, respaldo y resultado.

## Revertir

```bash
./revertir.sh
```

Vuelve a la imagen anterior, o a la que indiques si sigue en el servidor. Cambia la imagen, **no la base**. Si alguna migración posterior impide trabajar a esa versión, se detiene. Ver [Despliegue fallido](procedimientos/despliegue-fallido.md).

## Reglas para las migraciones

- Una migración registrada no se modifica; se escribe otra. `npm run db:registrar` guarda su huella y la auditoría detecta cambios.
- Solo agregan. Quitar o renombrar algo toma dos versiones: primero el código deja de usarlo y después se quita. Así la versión anterior sigue funcionando con la base nueva y se puede volver sola.
- Si no hay alternativa, empieza con `-- incompatible: motivo` y la entrega declara `--ventana`. Sin las dos cosas, GitHub rechaza el cambio.

| Entrega | Instalación automática | Si falla después de migrar |
|---|---|---|
| Sin migraciones, o solo agregan | Sí, en su horario | Vuelve sola a la imagen anterior |
| Con ventana declarada, sin migración incompatible | No | Vuelve sola a la imagen anterior |
| Con migración incompatible | No | Se detiene. Corrección hacia adelante o restauración, decidida por una persona |

## Probar sin publicar

Para una prueba en un equipo de desarrollo, con `.env` completo, construye y levanta `soren:local`:

```bash
docker compose build migrar && docker compose up -d
```

## Ambientes

| Ambiente | Datos | Cómo |
|---|---|---|
| Desarrollo | Ficticios | `npm run dev` y `compose.dev.yml` |
| Revisión | De prueba o importados para conciliar | El mismo `compose.yml`, con otro `.env`, base, bucket, claves y dominio, y `AMBIENTE=revision`. La interfaz lo avisa siempre |
| Producción | Reales | `AMBIENTE=produccion` |

Lo ideal es que revisión viva en otro servidor. Si comparte el VPS, usa otra carpeta y otros puertos (`PUERTO_HTTP`, `PUERTO_HTTPS`), define `COMPOSE_PROJECT_NAME=soren-revision` antes de cada guion y suma su memoria. Nunca apuntes revisión a la base, el bucket o las claves de producción.
