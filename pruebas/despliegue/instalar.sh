#!/usr/bin/env bash
# Arnés de despliegue: instala SOREN desde cero en contenedores aislados, con claves nuevas y un S3 de prueba, y comprueba la separación
# de credenciales, el respaldo y su restauración, la caída de dependencias, el monitor y la reversión. No usa ningún servicio real. Al terminar borra lo que creó.
# shellcheck disable=SC2015 # «bien» no falla: A && bien || mal equivale a un si/si no.
set -euo pipefail
raiz="$(cd "$(dirname "$0")/../.." && pwd)"; trabajo="$(mktemp -d)"
export COMPOSE_PROJECT_NAME=soren-prueba-$$ COMPOSE_ENV_FILES="$trabajo/env" COMPOSE_FILE="$raiz/despliegue/compose.yml:$raiz/pruebas/despliegue/prueba.yml${COMPOSE_EXTRA:+:$COMPOSE_EXTRA}" RESPALDO_DIRECTORIO="$trabajo/respaldos"
cd "$raiz/despliegue"; ! [ -e .version-anterior ] || cp -p .version-anterior "$trabajo/version-anterior"
# shellcheck disable=SC2154 # «r» se asigna dentro del propio trap.
trap 'r=$?; [ $r = 0 ] || docker compose logs --tail 40 roles migrar gestion portal worker || true; docker compose down -v --remove-orphans > /dev/null 2>&1; docker rmi soren:prueba soren:prueba-siguiente > /dev/null 2>&1; rm -f .version-anterior; ! [ -e "$trabajo/version-anterior" ] || cp -p "$trabajo/version-anterior" .version-anterior; rm -rf "$trabajo"; exit $r' EXIT
bien() { echo "  bien  $1"; }; mal() { echo "  FALLA $1" >&2; exit 1; }
igual() { [ "$1" = "$2" ] && bien "$3" || mal "$3: se esperaba «$2» y llegó «$1»"; }

sed -e 's/^AMBIENTE=.*/AMBIENTE=revision/' -e 's/^VERSION=.*/VERSION=prueba/' -e 's/^DOMINIO_GESTION=.*/DOMINIO_GESTION=gestion.localhost/' -e 's/^DOMINIO_PORTAL=.*/DOMINIO_PORTAL=clientes.localhost/' -e 's|^S3_ENDPOINT=.*|S3_ENDPOINT=http://s3:9000|' -e 's/^S3_BUCKET=.*/S3_BUCKET=soren/' \
  -e 's/^\(S3_GESTION_[A-Z_]*\)=$/\1=GESTION/' -e 's/^\(S3_PORTAL_[A-Z_]*\)=$/\1=PORTAL/' -e 's/^PUERTO_HTTP=.*/PUERTO_HTTP=18080/' -e 's/^PUERTO_HTTPS=.*/PUERTO_HTTPS=18443/' .env.example > "$trabajo/env"
salida="$(./preparar-env.sh "$trabajo/env")"; clave="$(sed -n 's/^CLAVE_BD_GESTION=//p' "$trabajo/env")"; token="$(sed -n 's/^SOPORTE_TOKEN=//p' "$trabajo/env")"
[ ${#clave} = 64 ] && ! grep -q "$clave" <<< "$salida" && bien "las claves se generan sin mostrarse" || mal "claves"
docker compose build --quiet migrar; docker compose up -d --quiet-pull 2> /dev/null; source ./comun.sh; esperar_sanos && bien "todos los procesos quedan sanos" || mal "arranque"

en_base() { docker compose exec -T postgres psql -qAt -U "$1" -d soren -c "$2" 2>&1 || true; }
grep -q "permission denied" <<< "$(en_base soren_portal 'select * from cobros')" && bien "el portal no lee cobros" || mal "portal lee cobros"
grep -q "permission denied" <<< "$(en_base soren_worker 'select * from usuarios')" && bien "el worker no lee cuentas" || mal "worker lee cuentas"
grep -q "permission denied" <<< "$(en_base soren_gestion 'delete from auditoria')" && bien "gestión no borra auditoría" || mal "gestión borra auditoría"
igual "$(docker compose exec -T worker sh -c 'env | grep -c ^S3_ || true')" 0 "el worker no recibe claves de archivos"
docker compose run --rm --no-deps -T migrar node dist/crear-admin.mjs "Empresa de prueba" admin@prueba.test "Persona de prueba" > /dev/null 2>&1 && bien "se crea la primera cuenta"
./respaldar.sh > /dev/null && ./verificar-restauracion.sh > /dev/null 2>&1 && bien "el respaldo se restaura y se comprueba"
igual "$(en_base soren "select string_agg(tipo || ':' || correcto, ',' order by creado_en) from respaldos")" "respaldo:true,restauracion:true" "ambos resultados quedan en SOREN"
igual "$(en_base soren "select count(*) from pg_database where datname like 'soren_verificacion%'")" 0 "no queda la base temporal"

G=https://gestion.localhost:18443 P=https://clientes.localhost:18443; C=(-sk --noproxy '*' --resolve gestion.localhost:18443:127.0.0.1 --resolve clientes.localhost:18443:127.0.0.1)
codigo() { curl "${C[@]}" -o /dev/null -w '%{http_code}' "$@"; }
hasta() { local v; for _ in $(seq 1 45); do v="$(codigo "$2")"; [ "$v" = "$1" ] && return 0; sleep 1; done; return 1; }
hasta 200 "$G/api/salud" && bien "SOREN atiende por HTTPS" || mal "HTTPS"
igual "$(codigo -H "Authorization: Bearer $token" "$G/api/salud/detalle")$(codigo "$G/api/salud/detalle")$(codigo -H "Authorization: Bearer $token" "$P/api/salud/detalle")" 200404404 "el estado interno exige el token y no existe en el portal"
igual "$(codigo "$P/finanzas")$(codigo "$P/api/v1/clientes")$(codigo "$G/portal")" 404404404 "cada dominio atiende solo lo suyo"
grep -q '<form[^>]*method="post"' <<< "$(curl "${C[@]}" "$G/ingresar")" && bien "el ingreso nunca envía la clave en la dirección" || mal "formulario de ingreso"
export URL_GESTION=$G URL_PORTAL=$P SOPORTE_TOKEN=$token CURL_OPCIONES="-k --noproxy * --resolve gestion.localhost:18443:127.0.0.1 --resolve clientes.localhost:18443:127.0.0.1" MONITOR_CONECTAR=127.0.0.1 MONITOR_DIAS_CERTIFICADO=0 MONITOR_REINTENTO=0 MONITOR_ESTADO="$trabajo/monitor"
igual "$(./monitor.sh | grep -E '^[a-z_]+$' | paste -sd,)" respaldo_solo_local "el monitor informa solo lo que falta: la copia externa"
curl -s localhost:9900/apagar > /dev/null; hasta 503 "$G/api/salud"; igual "$(codigo "$G/api/salud")$(codigo "$G/api/salud/listo")" 503200 "sin almacenamiento, SOREN sigue atendiendo y lo informa"; curl -s localhost:9900/apagar > /dev/null
docker compose stop -t 3 postgres 2> /dev/null; hasta 503 "$G/api/salud/listo"; igual "$(codigo "$G/api/salud/vivo")$(codigo "$G/api/salud/listo")" 200503 "sin base, el proceso vive y declara que no puede atender"
docker compose start postgres 2> /dev/null; hasta 200 "$G/api/salud/listo" && bien "se recupera sin reiniciar SOREN" || mal "recuperación"
registro="$(docker compose logs --no-log-prefix gestion portal worker migrar roles)"
while read -r secreto; do ! grep -q "$secreto" <<< "$registro" || mal "una clave aparece en el registro"; done < <(sed -nE 's/^(POSTGRES_PASSWORD|CLAVE_BD_[A-Z]+|SOPORTE_TOKEN)=//p' "$trabajo/env"); bien "ninguna clave aparece en los registros"

# Reversión: la versión siguiente agrega una migración; primero una incompatible, después una compatible.
siguiente() { printf 'FROM soren:prueba\nRUN echo "%s" > migraciones/9999_prueba.sql\n' "$1" | docker build --quiet -t soren:prueba-siguiente - > /dev/null; sed -i 's/^VERSION=.*/VERSION=prueba-siguiente/' "$trabajo/env"; }
siguiente "-- incompatible: arnés"; docker compose up -d --no-build --no-deps gestion portal worker 2> /dev/null; esperar_sanos || mal "versión siguiente"
rechazo="$(./revertir.sh prueba 2>&1 || true)"; grep -q "no puede trabajar con la base actual por: 9999_prueba.sql" <<< "$rechazo" && bien "no revierte ante una migración incompatible" || mal "reversión incompatible: $rechazo"
igual "$(docker inspect -f '{{.Config.Image}}' "$(docker compose ps -q gestion)")" soren:prueba-siguiente "y no toca lo que está en marcha"
siguiente "-- solo agrega"; ./revertir.sh prueba > /dev/null 2>&1 || mal "reversión compatible"
igual "$(docker inspect -f '{{.Config.Image}}' "$(docker compose ps -q gestion)") $(codigo "$G/api/salud/listo")" "soren:prueba 200" "revierte la imagen y vuelve a atender"
echo "Despliegue comprobado"
