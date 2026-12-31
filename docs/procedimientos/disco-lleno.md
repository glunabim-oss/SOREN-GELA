# Disco lleno

**Señales:** alerta de espacio, o errores «No space left on device».

## Confirmar

```bash
df -h / && docker system df && du -sh respaldos
```

## Liberar, en este orden

1. Imágenes antiguas de SOREN. Conserva la actual y la de `.estado/anterior`, que hace falta para revertir:

```bash
docker images soren
```

```bash
docker rmi soren:VERSION_ANTIGUA
```

2. Imágenes sin nombre, de descargas interrumpidas:

```bash
docker image prune --force
```

3. Respaldos locales, **solo** si su copia externa está comprobada en Soporte técnico. Conserva al menos los 7 últimos.

4. Bases temporales de una restauración, si ya nadie las usa: revisa `docker compose exec postgres psql -U soren -l`.

**No hagas:** `docker system prune --volumes` ni `docker compose down -v`. **Borran la base.** Tampoco borres archivos dentro del volumen de PostgreSQL.

Los registros de los contenedores no son la causa: están limitados a 50 MB por servicio.

**Después:** si la base se detuvo, sigue [Base de datos no disponible](base-de-datos-no-disponible.md).

**Escalar si** el espacio vuelve a bajar del 15 % en una semana: hay que ampliar el disco.
