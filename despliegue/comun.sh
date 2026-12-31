# shellcheck shell=bash
# Funciones compartidas por los guiones. Respetan COMPOSE_PROJECT_NAME y COMPOSE_ENV_FILES, para operar también el ambiente de revisión.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"; umask 077
ENV="${COMPOSE_ENV_FILES:-.env}"
# Memoria del proceso que despliega: bloqueo, historial, versión anterior y entregas que no deben reintentarse solas.
ESTADO="${SOREN_ESTADO:-$PWD/.estado}"; mkdir -p "$ESTADO"
psql_admin() { docker compose exec -T postgres psql -qAt -v ON_ERROR_STOP=1 -U soren "$@"; }
valor() { sed -n "s/^$1=//p" "$ENV" | tail -1; }
poner() { local n; n="$(mktemp "$ENV.XXXX")"; { grep -v "^$1=" "$ENV" || true; echo "$1=$2"; } > "$n"; mv "$n" "$ENV"; }
# anotar tipo correcto archivo bytes sha256 externo detalle → queda en Soporte técnico. Si la base no responde, no detiene el guion.
anotar() {
  docker compose exec -T postgres psql -q -v ON_ERROR_STOP=1 -U soren_respaldo -d soren -v tipo="$1" -v correcto="$2" -v archivo="$3" -v bytes="$4" -v sha="$5" -v externo="$6" -v detalle="$7" \
    <<< "insert into respaldos (tipo, correcto, archivo, bytes, sha256, externo, detalle) values (:'tipo', :'correcto', nullif(:'archivo',''), nullif(:'bytes','')::bigint, nullif(:'sha',''), :'externo', nullif(:'detalle',''))" || echo "Aviso: no se pudo anotar el resultado en SOREN." >&2
}
# Un guion de mantenimiento a la vez.
exclusivo() { exec 9> "$ESTADO/bloqueo"; flock -n 9 || { echo "Ya hay otro guion de SOREN en marcha." >&2; exit "${si_ocupado:-1}"; }; }
esperar_sanos() {
  local s c i; for _ in $(seq 1 "${ESPERA_INTENTOS:-80}"); do
    s=si; for c in gestion portal worker; do
      i="$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}} {{.RestartCount}}' "$(docker compose ps -aq "$c" | head -1)" 2>/dev/null)" || i="ausente 0"
      # Un proceso que ya se cayó varias veces no va a mejorar esperando.
      [ "${i#* }" -lt 4 ] || return 1
      [ "${i% *}" = "$([ "$c" = worker ] && echo running || echo healthy)" ] || s=no
    done
    [ $s = si ] && return 0; sleep 1.5
  done; return 1
}

# --- Versiones ---
# Nombre legible de las imágenes que quedan en el servidor: soren:0.1.0. Evita que una limpieza las borre.
# shellcheck disable=SC2034 # la usan los guiones que cargan este archivo
NOMBRE="${SOREN_NOMBRE:-soren}"
etiqueta() { docker image inspect -f "{{index .Config.Labels \"org.opencontainers.image.$2\"}}" "$1" 2>/dev/null || true; }
mayor() { [ "$1" != "$2" ] && [ "$(printf '%s\n%s\n' "$1" "$2" | sort -V | tail -1)" = "$1" ]; }
migraciones_de() { docker run --rm --network none --entrypoint sh "$1" -c 'cd migraciones && ls *.sql' | sort; }
# Migraciones que trae $1 y no trae $2, y cuáles de ellas impiden volver.
agrega() { comm -13 <(migraciones_de "$2") <(migraciones_de "$1"); }
impiden_volver() { local m; m="$(agrega "$1" "$2")"; [ -z "$m" ] || docker run --rm --network none --entrypoint sh "$1" -c "cd migraciones && grep -l '^-- *incompatible:' ${m//$'\n'/ } || true"; }
aplicadas() { psql_admin -d soren -c "select case when to_regclass('drizzle.__drizzle_migrations') is null then 0 else (xpath('/row/n/text()', query_to_xml('select count(*) as n from drizzle.__drizzle_migrations', false, true, '')))[1]::text::int end"; }

# evento estado detalle → historial local siempre, y en SOREN cuando la base y la tabla están disponibles. Usa las variables del despliegue en curso.
# shellcheck disable=SC2154 # las asigna el guion que llama
evento() {
  local linea; linea="$(jq -nc --arg despliegue "$despliegue" --arg estado "$1" --arg detalle "${2:-}" --arg version "$version" --arg revision "$revision" --arg digest "${digest:-}" --arg anterior "${instalada:-}" --arg origen "$origen" --arg respaldo "${respaldo:-}" --arg esquema "$(aplicadas 2>/dev/null || true)" --arg en "$(date -u +%Y-%m-%dT%H:%M:%S.%3NZ)" '$ARGS.named')"
  echo "$linea" >> "$ESTADO/historial.jsonl"; echo "$linea" >> "$ESTADO/por_anotar.jsonl"
  echo "[$(date +%H:%M:%S)] $1${2:+: $2}"
  if docker compose exec -T postgres psql -q -v ON_ERROR_STOP=1 -U soren_respaldo -d soren -v lote="$(jq -sc . "$ESTADO/por_anotar.jsonl")" > /dev/null 2>&1 <<< "insert into despliegue_eventos (despliegue, estado, version, revision, digest, version_anterior, origen, esquema, respaldo, detalle, creado_en)
    select (x->>'despliegue')::uuid, x->>'estado', x->>'version', x->>'revision', nullif(x->>'digest',''), nullif(x->>'anterior',''), x->>'origen', nullif(x->>'esquema','')::int, nullif(x->>'respaldo',''), nullif(x->>'detalle',''), (x->>'en')::timestamptz from json_array_elements(:'lote'::json) x"
  then : > "$ESTADO/por_anotar.jsonl"; fi
}
# levantar imagen → cambia los procesos a esa imagen, sin tocar la base, y espera a que atiendan.
levantar() {
  export SOREN_IMAGEN="$1"
  docker compose up -d --no-build --no-deps gestion portal worker 2>&1 | grep -iE "error|fail" >&2 || true
  esperar_sanos || return 1
  docker compose up -d --no-build --no-deps caddy > /dev/null 2>&1 || return 1
  # Recién creado puede tardar en aceptar órdenes. Una configuración inválida falla siempre.
  local _; for _ in 1 2 3 4 5 6; do docker compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile > /dev/null 2>&1 && return 0; sleep 1; done; return 1
}
