#!/usr/bin/env bash
# Respaldo de la base. Deja un archivo verificado y conserva los últimos RESPALDOS_CONSERVAR (30).
# Si RESPALDO_REMOTO está definido (por ejemplo "copias:soren"), lo copia fuera del servidor con rclone.
set -euo pipefail
cd "$(dirname "$0")"
destino="${RESPALDO_DIRECTORIO:-$PWD/respaldos}"; umask 077; mkdir -p "$destino"
archivo="$destino/soren-$(date -u +%Y%m%dT%H%M%SZ).dump"
trap 'rm -f "$archivo.parcial"' EXIT
docker compose exec -T postgres pg_dump -U soren -d soren -Fc > "$archivo.parcial"
docker compose exec -T postgres pg_restore --list < "$archivo.parcial" > /dev/null
mv "$archivo.parcial" "$archivo"
if [ -n "${RESPALDO_REMOTO:-}" ]; then rclone copy "$archivo" "$RESPALDO_REMOTO"; fi
find "$destino" -maxdepth 1 -name 'soren-*.dump' | sort -r | tail -n "+$(( ${RESPALDOS_CONSERVAR:-30} + 1 ))" | xargs -r rm --
echo "Respaldo listo: $archivo"
