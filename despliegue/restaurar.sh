#!/usr/bin/env bash
# Uso: restaurar.sh archivo.dump [base]
# Restaura en una base NUEVA (por defecto soren_restaurada). Nunca toca la base en uso.
set -euo pipefail
archivo="$(realpath "${1:?Indica el archivo .dump}")"; base="${2:-soren_restaurada}"
cd "$(dirname "$0")"
[[ "$base" =~ ^[a-z_][a-z0-9_]*$ && "$base" != soren ]] || { echo "Elige otro nombre de base; «soren» es la que está en uso."; exit 1; }
docker compose exec -T postgres createdb -U soren "$base"
docker compose exec -T postgres pg_restore -U soren -d "$base" --exit-on-error --single-transaction < "$archivo"
docker compose exec -T postgres psql -U soren -d "$base" -c "select (select count(*) from proyectos) as proyectos, (select count(*) from cuotas) as cuotas, (select count(*) from cobros) as cobros, (select count(*) from auditoria) as auditoria, (select max(creado_en) from auditoria) as ultimo_movimiento"
echo "Restaurado en la base «$base». Para ponerla en uso, sigue docs/despliegue.md."
