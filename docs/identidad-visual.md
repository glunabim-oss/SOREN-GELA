# Identidad visual

SOREN usa el formato **GELA Engineering Lab**, el mismo de LIV: marino y cian del logo, fondo claro, hojas blancas redondeadas y botones con degradado azul. El verde oscuro del primer encargo quedó descartado.

| | |
|---|---|
| Fuente única de colores, medidas y letra | `src/app/tokens.css`, versión 1.3.0 |
| Colores de estados y grupos en tableros | `src/ui/colores.ts` |
| Procedencia | Interfaz de LIV (`ui/cara.css`) y logotipo de GELA, copiados en diciembre de 2026 |
| Recursos propios | `src/ui/marca/`: logo, plano de fondo, nombre SOREN y letra Selawik (OFL 1.1) |

**Departamentos.** Cada área tiene un color (`--area-…`): Comercial celeste, Operaciones azul, Finanzas verde y Dirección marino. Se aplica con `data-area` en el marco y tiñe menú, títulos y botones de su pantalla. El rojo queda para atrasos y vencimientos.

**Tonos de área.** `--area-…` admite texto blanco encima. `--area-…-2` es para rellenos y `--tinte-…`, para el fondo de la pantalla.

**Ilustraciones.** Los pisos, las torres, la plaza y las figuras de `src/ui/escena/` se modelaron para SOREN con Blender, sin recursos de terceros. Son imágenes WebP sin texto. Los dibujos no llevan información por sí solos: el dato siempre está escrito al lado.

**Independencia.** Los archivos son copias dentro de SOREN. No se pide nada a LIV ni a Internet para dibujar la interfaz.

**Letra.** Segoe UI si el equipo la tiene; si no, Selawik, que tiene las mismas medidas.

## Cambiar la identidad

1. Cambia el valor en `tokens.css` y sube su versión: el último número si es un ajuste, el del medio si agrega tokens y el primero si cambia la marca.
2. Los estados en tableros llevan texto blanco encima: conserva un contraste de 4,5:1.
3. Si cambia la marca GELA, actualiza también LIV. No se sincronizan solos.

`npm run auditar` señala cualquier color escrito fuera de esos archivos. La única excepción es el color del navegador en `layout.tsx`, que no admite variables.
