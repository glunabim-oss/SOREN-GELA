# shellcheck shell=bash
# Funciones compartidas por los guiones. Respetan COMPOSE_PROJECT_NAME y COMPOSE_ENV_FILES, para operar también el ambiente de revisión.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"; umask 077
ENV="${COMPOSE_ENV_FILES:-.env}"
psql_admin() { docker compose exec -T postgres psql -qAt -v ON_ERROR_STOP=1 -U soren "$@"; }
valor() { sed -n "s/^$1=//p" "$ENV" | tail -1; }
poner() { local n; n="$(mktemp "$ENV.XXXX")"; { grep -v "^$1=" "$ENV" || true; echo "$1=$2"; } > "$n"; mv "$n" "$ENV"; }
# anotar tipo correcto archivo bytes sha256 externo detalle → queda en Soporte técnico. Si la base no responde, no detiene el guion.
anotar() {
  docker compose exec -T postgres psql -q -v ON_ERROR_STOP=1 -U soren_respaldo -d soren -v tipo="$1" -v correcto="$2" -v archivo="$3" -v bytes="$4" -v sha="$5" -v externo="$6" -v detalle="$7" \
    <<< "insert into respaldos (tipo, correcto, archivo, bytes, sha256, externo, detalle) values (:'tipo', :'correcto', nullif(:'archivo',''), nullif(:'bytes','')::bigint, nullif(:'sha',''), :'externo', nullif(:'detalle',''))" || echo "Aviso: no se pudo anotar el resultado en SOREN." >&2
}
# Un guion de mantenimiento a la vez.
exclusivo() { exec 9> ".bloqueo"; flock -n 9 || { echo "Ya hay otro guion de SOREN en marcha." >&2; exit 1; }; }
esperar_sanos() {
  local s c; for _ in $(seq 1 "${ESPERA_INTENTOS:-40}"); do
    s=si; for c in gestion portal worker; do [ "$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$(docker compose ps -aq "$c" | head -1)" 2>/dev/null)" = "$([ $c = worker ] && echo running || echo healthy)" ] || s=no; done
    [ $s = si ] && return 0; sleep 3
  done; return 1
}
