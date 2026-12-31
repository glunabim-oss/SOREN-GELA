#!/usr/bin/env bash
# Respaldo de la base con el usuario de solo lectura. Verifica el archivo, lo anota en SOREN y conserva los últimos RESPALDOS_CONSERVAR (30).
# Con RESPALDO_REMOTO (por ejemplo "copias:soren") lo copia fuera del servidor con rclone y comprueba la copia.
source "$(dirname "$0")/comun.sh"; [ -n "${SOREN_SIN_BLOQUEO:-}" ] || exclusivo
destino="${RESPALDO_DIRECTORIO:-$PWD/respaldos}"; mkdir -p "$destino"
archivo="$destino/soren-$(date -u +%Y%m%dT%H%M%SZ).dump"; paso="crear el archivo"
fallo() { rm -f "$archivo.parcial"; anotar respaldo false "" "" "" false "Falló al $paso"; echo "El respaldo falló al $paso." >&2; }
trap fallo ERR
docker compose exec -T postgres pg_dump -U soren_respaldo -d soren -Fc > "$archivo.parcial"
paso="comprobar el archivo"; docker compose exec -T postgres pg_restore --list < "$archivo.parcial" > /dev/null
mv "$archivo.parcial" "$archivo"
bytes="$(stat -c %s "$archivo")"; sha="$(sha256sum "$archivo" | cut -d' ' -f1)"; externo=false; detalle="Solo en este servidor"
trap - ERR
if [ -n "${RESPALDO_REMOTO:-}" ]; then
  if rclone copyto "$archivo" "$RESPALDO_REMOTO/$(basename "$archivo")" && rclone check "$destino" "$RESPALDO_REMOTO" --include "$(basename "$archivo")" --one-way --download; then externo=true; detalle="Copia externa comprobada"; else detalle="Falló la copia externa"; fi
fi
anotar respaldo true "$(basename "$archivo")" "$bytes" "$sha" "$externo" "$detalle"
find "$destino" -maxdepth 1 -name 'soren-*.dump' | sort -r | tail -n "+$(( ${RESPALDOS_CONSERVAR:-30} + 1 ))" | xargs -r rm --
echo "Respaldo listo: $archivo ($detalle)"
[ -z "${RESPALDO_REMOTO:-}" ] || [ "$externo" = true ]
