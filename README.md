# SOREN

Intelligent Workspace: el sistema de gestión empresarial de GELA. Reúne Comercial, Finanzas, Operaciones y Dirección sobre un mismo proyecto, con un portal de solo lectura para clientes.

Es una primera entrega. Lo terminado y lo pendiente está en [docs/estado.md](docs/estado.md). Monday sigue siendo la fuente oficial.

## Verlo en tu computador

En Windows 10 u 11 no hay que instalar nada: descarga `SOREN-…-windows.zip` desde [la última versión](https://github.com/glunabim-oss/SOREN-GELA/releases/latest), extráelo completo y abre `INICIAR_SOREN` con doble clic. Trae datos de demostración, y lo que cambies queda guardado solo en ese equipo, en `%LOCALAPPDATA%\GELA\SOREN`.

El ZIP lo arma `node scripts/paquete-local.mjs windows` después de `npm run build`. Incluye Node.js y PostgreSQL portátiles, con versión y huella fijas en `local/fuentes.json`. No es la forma de instalar SOREN en un servidor.

## Desarrollarlo

Necesitas Node.js 22 y Docker (o un PostgreSQL 16 propio con un usuario que pueda crear bases y usuarios).

```bash
cp .env.example .env
```

```bash
docker compose -f compose.dev.yml up -d --wait
```

```bash
npm ci
```

```bash
npm run db:migrar
```

```bash
npm run db:demo
```

```bash
npm run dev
```

Abre http://localhost:3000. `db:demo` muestra las cuentas, la clave común y el enlace del portal. Son datos ficticios: la interfaz lo avisa siempre y el comando se niega a correr en producción o sobre una base con datos.

Para las alertas automáticas, deja corriendo en otra terminal:

```bash
npm run worker
```

Para partir sin datos de demostración, reemplaza `db:demo` por:

```bash
npm run admin:crear -- "Mi empresa" correo@empresa.cl "Nombre Apellido"
```

## Comprobar cambios

```bash
npm test
```

```bash
npm run auditar
```

El primero ejecuta los arneses, cada uno en una base aislada. El segundo revisa tipos, arquitectura, seguridad, licencias y migraciones, y deja un informe con el commit exacto. Si cambias un contrato, un permiso o la API, regenera sus documentos con `npm run docs:generar`.

Si el cambio llega al servidor, declara su versión y sus novedades: `npm run entrega -- preparar menor "Qué cambia para las personas"`. La política está en [docs/versionado.md](docs/versionado.md).

## Documentación

| Para | Documentos |
|---|---|
| Entender | [Arquitectura](docs/arquitectura.md), [decisiones](docs/decisiones.md), [modelo de datos](docs/modelo-datos.md), [finanzas](docs/finanzas.md), [identidad visual](docs/identidad-visual.md) |
| Integrar | [API para LIV](docs/api.md), [OpenAPI](docs/openapi.json), [catálogo de errores](docs/catalogo-errores.md), [migración desde Monday](docs/migracion.md) |
| Auditar | [Contratos](docs/contratos/README.md), [matriz de permisos](docs/matriz-permisos.md), [arneses y controles](docs/pruebas.md), [correcciones de 9a4dd15](docs/correcciones-9a4dd15.md) |
| Operar | [Versiones y entregas](docs/versionado.md), [despliegue](docs/despliegue.md), [trazabilidad y monitoreo](docs/observabilidad.md), [alertas](docs/alertas.md), [respaldo y recuperación](docs/respaldo-y-recuperacion.md), [procedimientos](docs/procedimientos/README.md) |
| Saber qué falta | [Estado](docs/estado.md) |
