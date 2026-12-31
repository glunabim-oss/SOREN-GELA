# Error de permisos

Hay dos casos muy distintos.

## Una persona ve «No tienes permiso»

Es SOREN funcionando. Un administrador revisa sus roles en Configuración y los compara con la [matriz de permisos](../matriz-permisos.md). «No existe» puede significar que el proyecto no está asignado a esa persona: se resuelve agregándola al equipo.

Pregunta siempre si **debe** tener ese acceso. No des el rol Administrador para salir del paso.

## Aparece un incidente `permiso_de_base`

El proceso intentó en la base algo que su usuario no tiene permitido. Puede ser un error de una versión nueva o un uso indebido.

1. Rastrea el código en Soporte técnico: indica la operación y el proceso.
2. Si empezó al actualizar, vuelve a aplicar los privilegios declarados:

```bash
docker compose up roles migrar
```

3. Si sigue, [revierte](despliegue-fallido.md) e informa el código.
4. Si **no** hubo actualización, trátalo como [acceso no autorizado](acceso-no-autorizado.md).

**No hagas:** `GRANT` a mano, ni conectar un proceso con el usuario `soren` o `soren_migraciones`. La próxima migración quita cualquier permiso que no esté en `src/datos/roles.ts`.
