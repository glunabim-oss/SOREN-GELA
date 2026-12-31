# SOREN

Intelligent Workspace: el sistema de gestión empresarial de GELA. Reúne Comercial, Finanzas, Operaciones y Dirección sobre un mismo proyecto, con un portal de solo lectura para clientes.

Es una primera entrega. Lo terminado y lo pendiente está en [docs/estado.md](docs/estado.md). Monday sigue siendo la fuente oficial.

## Ejecutar en tu equipo

Necesitas Node.js 22 y Docker (o un PostgreSQL 16 propio con un usuario que pueda crear bases).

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
npm run typecheck && npm test
```

Las pruebas usan una base aparte (`DATABASE_URL_PRUEBAS`) que se crea sola y se vacía en cada ejecución.

## Documentación

| Documento | Contenido |
|---|---|
| [Arquitectura](docs/arquitectura.md) | Decisiones, límites entre módulos, permisos y supuestos |
| [Modelo de datos](docs/modelo-datos.md) | Entidades, estados, unicidad y política de archivo |
| [Finanzas](docs/finanzas.md) | Porcentajes, redondeo, impuestos, UF, cobros y repartos |
| [API para LIV](docs/api.md) | Autenticación, alcances, idempotencia y propuestas |
| [Migración desde Monday](docs/migracion.md) | Formatos, conflictos y conciliación |
| [Despliegue](docs/despliegue.md) | Instalación en el segundo VPS, respaldos y restauración |
| [Estado](docs/estado.md) | Qué funciona, qué falta y qué no está verificado |
