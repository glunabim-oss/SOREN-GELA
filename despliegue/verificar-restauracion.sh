#!/usr/bin/env bash
# Prueba que el último respaldo (o el indicado) sirve: lo restaura en una base temporal, comprueba los datos y borra la temporal.
source "$(dirname "$0")/comun.sh"; exclusivo
archivo="${1:-$(find "${RESPALDO_DIRECTORIO:-$PWD/respaldos}" -maxdepth 1 -name 'soren-*.dump' | sort | tail -1)}"
[ -f "$archivo" ] || { echo "No hay un respaldo para verificar." >&2; anotar restauracion false "" "" "" false "No había respaldo"; exit 1; }
base="soren_verificacion_$(date +%s)"; inicio=$SECONDS
trap 'psql_admin -d postgres -c "drop database if exists $base with (force)"' EXIT
if salida="$(./restaurar.sh "$archivo" "$base" 2>&1)"; then bien=true; detalle="Restaurado y comprobado en $((SECONDS - inicio)) s"; else bien=false; detalle="No superó la comprobación"; fi
echo "$salida" | grep -v "Para ponerla en uso" || true
anotar restauracion "$bien" "$(basename "$archivo")" "$(stat -c %s "$archivo")" "$(sha256sum "$archivo" | cut -d' ' -f1)" false "$detalle"
echo "$detalle"; [ "$bien" = true ]
