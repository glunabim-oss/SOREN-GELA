#!/usr/bin/env bash
# Crea .env si no existe y genera las claves internas que falten. No muestra ninguna ni cambia las que ya tienen valor.
set -euo pipefail
cd "$(dirname "$0")"; umask 077
archivo="${1:-.env}"
[ -f "$archivo" ] || cp .env.example "$archivo"
chmod 600 "$archivo"
for v in POSTGRES_PASSWORD CLAVE_BD_MIGRACIONES CLAVE_BD_GESTION CLAVE_BD_WORKER CLAVE_BD_PORTAL CLAVE_BD_RESPALDO CLAVE_SEGUNDO_FACTOR SOPORTE_TOKEN; do
  grep -q "^$v=" "$archivo" || echo "$v=" >> "$archivo"
  if grep -q "^$v=$" "$archivo"; then
    # Por la entrada estándar, para que la clave no aparezca en la lista de procesos.
    openssl rand -hex 32 | { read -r clave; nuevo="$(mktemp "$archivo.XXXX")"; while IFS= read -r l || [ -n "$l" ]; do if [ "$l" = "$v=" ]; then printf '%s=%s\n' "$v" "$clave"; else printf '%s\n' "$l"; fi; done < "$archivo" > "$nuevo"; mv "$nuevo" "$archivo"; }
    echo "Generada: $v"
  fi
done
pendientes="$(grep -E '^(S3_ENDPOINT|S3_BUCKET|S3_(GESTION|PORTAL)_\w+)=$' "$archivo" | tr -d = | paste -sd ' ' || true)"
if [ -n "$pendientes" ]; then echo "Falta completar a mano en $archivo: $pendientes"; else echo "$archivo está completo"; fi
