# Migración desde Monday

Importar no crea proyectos. Cada fila queda pendiente en Configuración → Importación hasta que una persona decide: crear el proyecto, vincularla a uno existente o descartarla con motivo. Nada se fusiona solo. Los datos originales de cada fila se conservan.

## Formatos admitidos

1. **Inventario de tableros**, tal como lo entregó la auditoría: `Área, Carpeta, Tablero, ID, Tipo, Visibilidad, Elementos, URL`. Solo se toman tableros principales cuyo nombre empieza con un código.
2. **Registros con código**, para exportar CRM, Registro de ID y Master: `tablero_id, elemento_id, codigo, nombre` y, si existen, `estado, cliente, area, url`.

El inventario de automatizaciones es una referencia para rediseñarlas y no se importa. Las áreas cuyo nombre contiene «TRIBUTARIA» se excluyen siempre.

```bash
npm run importar -- inventario.csv registros.csv
```

En el servidor, desde `despliegue/`:

```bash
docker compose run --rm -v "$PWD/importaciones:/datos:ro" worker node dist/importar.mjs /datos/inventario.csv
```

## Conflictos que detecta

- Un código usado con nombres distintos.
- Un código repetido en la misma fuente, aunque el nombre sea igual.
- Estados contradictorios entre fuentes.
- Un código que ya pertenece a otro proyecto en SOREN.
- Un código fuera del formato habitual.

Con el inventario entregado aparecen el duplicado de `ID-0167` y el formato de `ID-165`. **El de `ID-002E` no se ve ahí**, porque uno de sus dos proyectos no tiene tablero propio: solo existe como elemento en CRM, Registro de ID y Master. Para detectarlo hay que cargar esa exportación en el segundo formato.

No hagas públicos esos archivos: contienen nombres de clientes. Las carpetas `importaciones/` están fuera de Git.

## Orden propuesto

1. Cargar inventario y registros; resolver los conflictos.
2. Crear clientes y conciliar proyectos. A los que sigan activos se les puede aplicar una plantilla desde su plan.
3. Comparar cantidades por estado con Monday.
4. Definir cómo entran las cuotas y cobros históricos (pendiente de desarrollar).
5. Acordar el cambio de cada módulo. Hasta entonces, Monday es la fuente oficial.
