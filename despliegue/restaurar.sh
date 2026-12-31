#!/usr/bin/env bash
# Uso: restaurar.sh archivo.dump [base]
# Restaura en una base NUEVA (por defecto soren_restaurada). Nunca toca la base en uso.
source "$(dirname "$0")/comun.sh" "$@"
archivo="$(realpath "${1:?Indica el archivo .dump}")"; base="${2:-soren_restaurada}"
[[ "$base" =~ ^[a-z_][a-z0-9_]*$ && "$base" != soren ]] || { echo "Elige otro nombre de base; «soren» es la que está en uso." >&2; exit 1; }
docker compose exec -T postgres createdb -U soren -O soren_migraciones "$base"
docker compose exec -T postgres pg_restore -U soren -d "$base" --exit-on-error --single-transaction < "$archivo"
psql_admin -d "$base" -c "revoke all on database $base from public; grant connect on database $base to soren_gestion, soren_worker, soren_portal, soren_respaldo"
echo "Restaurado en la base «$base»."
docker compose run --rm --no-deps -T migrar node dist/verificar.mjs "$base"
echo "Para ponerla en uso, sigue docs/procedimientos/restauracion.md."
