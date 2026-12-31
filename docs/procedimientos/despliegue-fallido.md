# Despliegue fallido

**Señales:** alerta «La última actualización no se completó», un estado `fallida` o `revertida` en Soporte técnico, o errores después de actualizar.

## Confirmar

```bash
tail -5 .estado/historial.jsonl | jq -r '[.en, .version, .estado, .detalle] | @tsv'
```

```bash
docker compose ps -a && docker compose logs --tail 100 roles migrar gestion portal worker
```

| Lo que ves | Significa | Qué hacer |
|---|---|---|
| `fallida`, «No se cambió nada» | Falló antes de migrar: red, disco, respaldo o un artefacto que no corresponde | Corrige la causa y repite `./actualizar.sh` |
| `revertida` | SOREN ya volvió solo a la versión anterior | Nada urgente. Informa el error: esa versión no se reinstala sola |
| `fallida`, «requiere una persona» | Migró algo que la versión anterior no entiende | Sigue abajo |
| `fallida`, «Tampoco respondió» | El problema no es la versión | [Caída del servicio](caida-del-servicio.md) |
| «El intento anterior se interrumpió» | El servidor se apagó a mitad | Comprueba que SOREN atienda y repite `./actualizar.sh` |
| `roles` terminó con error | Falta una clave en `.env` | `./preparar-env.sh` |

El detalle de la migración queda en `.estado/migracion.log`.

## Los errores aparecieron después

Si la versión quedó `instalada` y luego se descubre un problema:

```bash
./revertir.sh
```

**Volver a una imagen no deshace la migración ni los datos.** El guion se niega si la versión anterior no puede trabajar con la base actual.

## No se puede volver atrás

SOREN no restaura datos por su cuenta: borraría lo registrado después del respaldo. Hay dos salidas, en este orden:

1. **Corregir hacia adelante.** Se publica una versión corregida y se instala con `./actualizar.sh --ventana`. No pierde nada.
2. **Restaurar** el respaldo que se hizo antes de migrar, cuyo nombre está en el historial. Con `--ventana` se hizo con SOREN detenido, así que mientras nadie haya vuelto a trabajar no se pierde nada. Después, sí. Lo decide Dirección y se hace siguiendo [Restauración](restauracion.md), con la imagen anterior en `SOREN_IMAGEN` de `.env`; está en `.estado/anterior` o en `docker images soren`.

**Documentos:** no dependen de la versión ni se borran al revertir. Al restaurar la base, lo subido después queda en el bucket sin registro, y lo borrado se recupera de sus versiones.

**Después:** comprueba el ingreso, el portal y la consistencia en Soporte técnico, y guarda los registros de la versión fallida.

**Escalar si** la versión anterior tampoco responde o la base no coincide con ninguna versión.
