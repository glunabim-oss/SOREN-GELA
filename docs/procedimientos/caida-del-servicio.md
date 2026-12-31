# Caída del servicio

**Señales:** el monitor externo avisa, el navegador no abre SOREN, o hay muchos fallos o reinicios.

## Confirmar

```bash
docker compose ps
```

```bash
docker compose logs --tail 80 gestion portal caddy
```

| Lo que ves | Sigue con |
|---|---|
| `gestion` o `portal` en `unhealthy` y la base no responde | [Base de datos no disponible](base-de-datos-no-disponible.md) |
| Empezó justo después de actualizar | [Despliegue fallido](despliegue-fallido.md) |
| «No space left on device» | [Disco lleno](disco-lleno.md) |
| Todo sano aquí, pero no abre desde Internet | DNS, cortafuegos o certificado: revisa `docker compose logs caddy` |
| Un proceso aparece `Exited (137)` | Superó su límite de memoria: guarda los registros y escala |

## Actuar

1. Guarda la evidencia antes de tocar nada:

```bash
docker compose logs --since 1h --no-log-prefix > ~/incidente-$(date +%Y%m%dT%H%M).log
```

2. Reinicia **una vez** solo el proceso afectado, por ejemplo:

```bash
docker compose restart gestion
```

3. Comprueba con `docker compose ps` y `curl https://gestion.gela.cl/api/salud`.

**Certificado:** Caddy lo renueva solo. Si falta menos de 14 días, casi siempre es el DNS o el puerto 80 bloqueado.

**Escalar si** no vuelve tras un reinicio, o si vuelve a caer en menos de una hora.
