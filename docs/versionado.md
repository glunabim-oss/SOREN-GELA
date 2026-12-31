# Versiones y entregas

## Cuatro datos distintos

| Dato | Responde | De dónde sale |
|---|---|---|
| Versión, `0.1.0` | Qué se ofrece a las personas | `package.json`, única fuente. La interfaz, la API, la imagen y el manifiesto la leen de ahí |
| Commit | Qué código es | Git |
| Digest, `sha256:…` | Qué imagen exacta corre | El registro, al publicarla. El servidor instala por digest, nunca por nombre |
| Esquema | Qué migraciones tiene la base | `drizzle.__drizzle_migrations`. Se compara con las que trae la versión |

La versión y sus novedades se ven al pie del menú. Los otros tres, solo en Soporte técnico.

## Declarar una entrega

En cada cambio que llega al servidor, antes de pedir revisión:

```bash
npm run entrega -- preparar menor "Los tableros permiten columnas propias"
```

| Tipo | Cuándo | Ejemplo |
|---|---|---|
| `parche` | Corrige sin cambiar cómo se usa | 1.4.2 → 1.4.3 |
| `menor` | Agrega o mejora | 1.4.2 → 1.5.0 |
| `mayor` | Obliga a cambiar la forma de trabajar o una integración | 1.4.2 → 2.0.0 |

Las novedades se escriben para quien usa SOREN. El número se calcula siempre desde `main`: repetir el comando corrige la declaración, no vuelve a subirla. Ningún robot hace commits de versión, así que no hay ciclos. GitHub rechaza el cambio si falta la declaración, el número no corresponde, se reescribe una entrega anterior o dos cambios piden el mismo número.

**No producen versión:** `docs/`, los `.md` de la raíz, `pruebas/`, `.github/`, los controles de auditoría y la configuración que solo se usa al desarrollar. La lista exacta está en `scripts/entrega.ts`.

**Necesitan ventana:** una migración que impide volver atrás, o cualquier cambio que no deba instalarse solo. Se declara con el motivo y el modo automático nunca lo instala:

```bash
npm run entrega -- preparar mayor "Los estados del proyecto cambian de nombre" --ventana "La versión anterior no entiende los estados nuevos"
```

## Publicar

Al integrar en `main`, una sola ejecución y un solo commit:

1. `imagen` construye **una vez**.
2. `pruebas`, `auditoria`, `despliegue` y `codeql` comprueban ese commit y esa imagen. `publicar` los exige por su nombre: si uno falla, falta o se omite, no publica.
3. `publicar` sube esa misma imagen a `ghcr.io/glunabim-oss/soren-gela` y crea la Release `v0.1.0` con `manifiesto.json`: versión, commit, digest, fecha, novedades, esquema y ventanas.

Repetir una ejecución la completa sin duplicar. El mismo número con otro contenido se rechaza. Si se integran varios cambios muy seguidos, GitHub puede publicar solo el último: el manifiesto conserva las ventanas de los intermedios.

**Una Release no significa que esté instalada.** Eso solo lo dice el [despliegue](despliegue.md#actualizar) y se ve en Soporte técnico.

### Activarlo

Está apagado. Para encenderlo, en GitHub:

1. Settings → Secrets and variables → Actions → Variables: crea `PUBLICAR_ENTREGAS` con el valor `si`.
2. Settings → Rules: protege `main` (cambios por PR y comprobaciones obligatorias) y las etiquetas `v*` para que no se muevan ni se borren.
3. Tras la primera publicación, el paquete puede quedar privado. Hazlo público, o deja en el servidor un acceso de solo lectura (`docker login ghcr.io` con un token `read:packages`).

La primera entrega sale con la siguiente integración en `main`, o ejecutando «Pruebas» a mano desde la pestaña Actions.

## Qué ve una persona

Una página abierta pregunta cada cinco minutos si SOREN cambió. Si cambió, avisa y ofrece recargar; **nunca recarga sola**. Los formularios sin guardar se conservan en esa pestaña y reaparecen al volver a abrirlos. Las claves y los archivos no se guardan, y cerrar sesión lo borra todo. Lo escrito directamente en una celda o fila nueva de un tablero no se conserva.
