# Despliegue fallido

**Señales:** `actualizar.sh` termina con «no quedó sana», o aparecen errores después de actualizar.

## Confirmar

```bash
docker compose ps -a && docker compose logs --tail 100 roles migrar gestion portal worker
```

| Lo que ves | Significa |
|---|---|
| `migrar` terminó con error | La migración se deshizo completa. La base sigue como antes |
| `roles` terminó con error | Falta una clave en `.env`: ejecuta `./preparar-env.sh` |
| Migró bien y no arranca | El problema está en la versión nueva |

## Volver a la versión anterior

```bash
./revertir.sh
```

**Volver a una imagen anterior no deshace la migración ni los datos.** El guion revisa qué migraciones quedan aplicadas. Si la versión anterior puede trabajar con ellas, vuelve. Si alguna está marcada como incompatible, se detiene: la única salida es [restaurar](restauracion.md) el respaldo que `actualizar.sh` hizo al empezar, y eso pierde lo registrado desde entonces. Es una decisión de Dirección.

**Después:** comprueba el ingreso y el portal, y guarda los registros de la versión fallida. No vuelvas a intentar la misma versión sin un cambio.

**Escalar si** la versión anterior tampoco responde: el problema no es la versión.
