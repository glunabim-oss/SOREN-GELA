# Worker detenido

**Señales:** «Automatizaciones» sin señal en Soporte técnico, o trabajos acumulados. Las personas pueden seguir trabajando; no se actualizan las alertas ni la limpieza. Como el worker también evalúa las alertas internas, su caída completa solo la detecta el monitor externo.

## Confirmar

```bash
docker compose ps worker && docker compose logs --tail 60 worker
```

## Actuar

- **Detenido:** `docker compose up -d worker`. Lo que estaba a medias se retoma una sola vez; repetir un trabajo no duplica su efecto.
- **Se reinicia sin parar:** guarda los registros, detenlo con `docker compose stop worker` y escala.
- **Trabajos en revisión manual:** abre el error en Soporte técnico. Si la causa ya se corrigió, «Reintentar». Tras 3 reintentos se bloquea a propósito. Descartar le corresponde a Dirección.

**No hagas:** levantar varios workers para apurar la cola, ni editar la tabla `trabajos`.

**Escalar si** el mismo trabajo vuelve a fallar después de corregir la causa.
