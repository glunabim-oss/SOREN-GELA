# Restauración

## Probar que un respaldo sirve

No toca la base en uso. Restaura en una temporal, comprueba y la borra:

```bash
./verificar-restauracion.sh
```

El resultado queda en Soporte técnico. Hazlo cada mes; pasados 35 días se abre una alerta.

## Recuperar de verdad

Volver a un respaldo **pierde todo lo registrado después de él**. Lo decide Dirección.

1. Avisa a las personas y detén las escrituras:

```bash
docker compose stop gestion portal worker
```

2. Si la base actual todavía responde, respáldala. Puede servir para rescatar lo posterior:

```bash
./respaldar.sh
```

3. Restaura en una base nueva y revisa las cantidades:

```bash
./restaurar.sh respaldos/soren-AAAAMMDDTHHMMSSZ.dump
```

4. Intercambia los nombres. La anterior se conserva:

```bash
docker compose exec postgres psql -U soren -d postgres -c 'alter database soren rename to soren_anterior' -c 'alter database soren_restaurada rename to soren'
```

5. Arranca. Vuelve a aplicar usuarios y migraciones de la imagen que indica `SOREN_IMAGEN` en `.env`. Si restauras por una versión fallida, pon ahí antes la anterior:

```bash
docker compose up -d
```

6. Comprueba el ingreso, el portal, la consistencia y que los últimos documentos se descarguen.

**Documentos:** no están en estos respaldos. Un archivo borrado se recupera desde las versiones del bucket. Lo subido después del respaldo sigue en el bucket, pero sin registro en SOREN: no lo borres hasta decidir si se vuelve a cargar.

**Perder el VPS completo:** instala en uno nuevo con el `.env` guardado aparte, trae el último respaldo externo y sigue desde el paso 3. Sin una copia externa y sin ese `.env` no es posible.

**Conserva `soren_anterior`** hasta que Finanzas y Operaciones confirmen que no falta nada.
