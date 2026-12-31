#!/usr/bin/env bash
# Arnés de entregas: publica versiones de mentira en un registro y un repositorio locales, y las instala con los guiones reales.
# Protege lo que pasa cuando algo sale mal: versión rota, migración que falla, cambio incompatible, artefacto alterado, dos despliegues a la vez.
# Uso: entregas.sh actualizar | fallas | incompatibles. Son independientes y pueden correr a la vez, también con instalar.sh: cada uno usa sus puertos.
# No usa GitHub ni ningún servicio real. Con SOREN_IMAGEN parte de esa imagen; si no, de soren:local. Al terminar borra lo que creó.
# shellcheck disable=SC2015 # «bien» no falla: A && bien || mal equivale a un si/si no.
set -euo pipefail
parte="${1:?actualizar, fallas o incompatibles}"; case "$parte" in actualizar) N=1 ;; fallas) N=2 ;; incompatibles) N=3 ;; *) exit 2 ;; esac
raiz="$(cd "$(dirname "$0")/../.." && pwd)"; trabajo="$(mktemp -d)"; base="${SOREN_IMAGEN:-soren:local}"; unset SOREN_IMAGEN
P_REGISTRO=1550$N P_ENTREGAS=1560$N; servidor="$trabajo/servidor"; web="$trabajo/web"
export COMPOSE_PROJECT_NAME=soren-entregas-$$ COMPOSE_ENV_FILES="$trabajo/env" COMPOSE_FILE="$servidor/despliegue/compose.yml:$servidor/pruebas/despliegue/prueba.yml" S3_PUERTO=990$N
export RESPALDO_DIRECTORIO="$trabajo/respaldos" SOREN_ESTADO="$trabajo/estado" ENTREGAS_API="http://127.0.0.1:$P_ENTREGAS" ENTREGAS_IMAGEN="127.0.0.1:$P_REGISTRO/soren" ESPACIO_MINIMO_MB=200 SOREN_NOMBRE="soren-entregas-$N"
export GIT_AUTHOR_NAME=arnes GIT_AUTHOR_EMAIL=arnes@prueba.test GIT_COMMITTER_NAME=arnes GIT_COMMITTER_EMAIL=arnes@prueba.test GIT_CONFIG_GLOBAL=/dev/null
limpiar() {
  local r=$?; [ $r = 0 ] || { cat "$SOREN_ESTADO/historial.jsonl" "$trabajo/ultimo" 2>/dev/null || true; docker compose logs --tail 25 migrar gestion portal worker caddy || true; }
  docker compose down -v --remove-orphans > /dev/null 2>&1 || true; docker rm -f "$COMPOSE_PROJECT_NAME-registro" > /dev/null 2>&1 || true; kill "$web_pid" 2>/dev/null || true
  docker images --format '{{.Repository}}:{{.Tag}} {{.ID}}' | awk -v r="$ENTREGAS_IMAGEN:" -v n="$SOREN_NOMBRE:" 'index($1, r) == 1 || index($1, n) == 1 {print $1}' | sort -u | xargs -r docker rmi -f > /dev/null 2>&1 || true
  rm -rf "$trabajo"; exit $r
}
web_pid=""; trap limpiar EXIT
bien() { echo "  bien  $1"; }; mal() { echo "  FALLA $1" >&2; exit 1; }
igual() { [ "$1" = "$2" ] && bien "$3" || mal "$3: se esperaba «$2» y llegó «$1»"; }

# El repositorio, el registro y la página de entregas, todos locales.
mkdir -p "$trabajo/fuente" "$web/releases/tags" "$web/manifiestos"; cd "$raiz"
git ls-files -co --exclude-standard -z | while IFS= read -r -d '' f; do ! [ -e "$f" ] || printf '%s\0' "$f"; done | tar c --null -T - | tar x -C "$trabajo/fuente"
cd "$trabajo/fuente"; git init -q -b main; git add -A; git commit -qm base; git init -q --bare -b main "$trabajo/origen.git"; git remote add origin "$trabajo/origen.git"; git push -q origin main; git clone -q "$trabajo/origen.git" "$servidor"
docker run -d --name "$COMPOSE_PROJECT_NAME-registro" -p "127.0.0.1:$P_REGISTRO:5000" registry:2 > /dev/null
python3 -m http.server "$P_ENTREGAS" --bind 127.0.0.1 --directory "$web" > /dev/null 2>&1 & web_pid=$!

ULTIMA="$(sed -n 's/^  "version": "\(.*\)",/\1/p' package.json)"
# publicar versión [migración SQL] [orden al construir] [motivo de ventana] → commit, etiqueta, imagen y manifiesto, como lo hace GitHub.
publicar() {
  local v="$1" sql="${2:-}" rev dig n; n="9$(tr -d . <<< "$v")_prueba"
  [ "$v" = "$ULTIMA" ] || git commit -q --allow-empty -m "v$v"
  git tag "v$v"; git push -q origin main "v$v"; rev="$(git rev-parse HEAD)"
  { echo "FROM $base"; echo "USER root"; echo "RUN echo '{\"version\":\"$v\",\"revision\":\"$rev\",\"construida\":\"2026-01-01T00:00:00Z\"}' > identidad.json"; echo "$MIGRACIONES_PREVIAS"
    [ -z "$sql" ] || echo "RUN echo '$sql' > migraciones/$n.sql && node -e 'const f=\"migraciones/meta/_journal.json\",j=JSON.parse(require(\"fs\").readFileSync(f));j.entries.push({idx:j.entries.length,version:\"7\",when:j.entries.at(-1).when+1,tag:\"$n\",breakpoints:true});require(\"fs\").writeFileSync(f,JSON.stringify(j))'"
    echo "${3:-}"; echo "USER node"; echo "LABEL org.opencontainers.image.version=$v org.opencontainers.image.revision=$rev org.opencontainers.image.created=2026-01-01T00:00:00Z"; } > "$trabajo/Dockerfile"
  docker build --quiet -t "$ENTREGAS_IMAGEN:$v" - < "$trabajo/Dockerfile" > /dev/null; docker push --quiet "$ENTREGAS_IMAGEN:$v" > /dev/null
  dig="$(docker image inspect -f '{{index .RepoDigests 0}}' "$ENTREGAS_IMAGEN:$v" | cut -d@ -f2)"
  # El formato es el del generador real; solo se cambian los datos de la versión de mentira.
  REVISION="$rev" IMAGEN="$ENTREGAS_IMAGEN" DIGEST="$dig" CONSTRUIDA=2026-01-01T00:00:00Z node scripts/entrega.ts manifiesto | jq --arg v "$v" --arg m "${4:-}" --arg i "$([[ "$sql" != *incompatible:* ]] || echo "$n.sql")" '.version = $v | .ventanas = (if $m == "" then [] else [{version: $v, motivo: $m}] end) | .esquema.incompatibles += ([$i] - [""])' > "$web/manifiestos/$v.json"
  jq -n --arg v "$v" --arg u "$ENTREGAS_API/manifiestos/$v.json" '{tag_name: ("v" + $v), draft: false, prerelease: false, assets: [{name: "manifiesto.json", url: $u}]}' | tee "$web/releases/tags/v$v" > "$web/releases/latest"
}
MIGRACIONES_PREVIAS=""
conservar() { MIGRACIONES_PREVIAS="$(printf '%s\nCOPY --from=%s /app/migraciones ./migraciones' "" "$ENTREGAS_IMAGEN:$1")"; }

sed -e 's/^AMBIENTE=.*/AMBIENTE=revision/' -e 's/^DOMINIO_GESTION=.*/DOMINIO_GESTION=gestion.localhost/' -e 's/^DOMINIO_PORTAL=.*/DOMINIO_PORTAL=clientes.localhost/' -e 's|^S3_ENDPOINT=.*|S3_ENDPOINT=http://s3:9000|' -e 's/^S3_BUCKET=.*/S3_BUCKET=soren/' \
  -e 's/^\(S3_GESTION_[A-Z_]*\)=$/\1=GESTION/' -e 's/^\(S3_PORTAL_[A-Z_]*\)=$/\1=PORTAL/' -e "s/^PUERTO_HTTP=.*/PUERTO_HTTP=1808$N/" -e "s/^PUERTO_HTTPS=.*/PUERTO_HTTPS=1844$N/" "$servidor/despliegue/.env.example" > "$trabajo/env"
cd "$servidor/despliegue"; ./preparar-env.sh "$trabajo/env" > /dev/null; docker compose up -d --quiet-pull s3 2> /dev/null
G=https://gestion.localhost:1844$N; C=(-sk --noproxy '*' --max-time 40 --resolve "gestion.localhost:1844$N:127.0.0.1")
codigo() { curl "${C[@]}" -o /dev/null -w '%{http_code}' "$1" || true; }
en_base() { docker compose exec -T postgres psql -qAt -U soren -d soren -c "$1"; }
version_viva() { docker compose exec -T gestion node -p 'require("./identidad.json").version'; }
# correr guion argumentos… → deja la salida en $trabajo/ultimo y el código en $r
correr() { r=0; "$@" > "$trabajo/ultimo" 2>&1 || r=$?; }
ultimo() { tail -1 "$SOREN_ESTADO/historial.jsonl" | jq -r .estado; }
lanzar() { (cd "$trabajo/fuente"; publicar "$@"); }

lanzar "$ULTIMA"; correr ./actualizar.sh; igual "$r $(ultimo) $(version_viva)" "0 instalada $ULTIMA" "instala la primera versión desde cero"
actual="$ULTIMA"
until [ "$(codigo "$G/api/salud/listo")" = 200 ]; do sleep 1; done
if [ "$parte" = actualizar ]; then
correr ./actualizar.sh; igual "$r $(tail -1 "$trabajo/ultimo")" "0 SOREN $ULTIMA ya está instalada." "repetirla no hace nada"

# Actualización compatible con personas trabajando y un segundo despliegue que intenta entrar.
lanzar 8.0.0 "CREATE TABLE prueba_a (id int);"; conservar 8.0.0
(until [ -e "$trabajo/basta" ]; do codigo "$G/ingresar"; echo; sleep 0.2; done > "$trabajo/codigos") & trafico=$!
./actualizar.sh > "$trabajo/ultimo" 2>&1 & uno=$!; sleep 2; segundo=0; ./actualizar.sh > "$trabajo/segundo" 2>&1 || segundo=$?; r=0; wait $uno || r=$?
sleep 1; touch "$trabajo/basta"; wait $trafico || true
igual "$r $(version_viva) $(en_base "select to_regclass('prueba_a') is not null")" "0 8.0.0 t" "actualiza y migra"
igual "$segundo $(cat "$trabajo/segundo")" "1 Ya hay otro guion de SOREN en marcha." "no admite dos despliegues a la vez"
igual "$(sort -u "$trabajo/codigos")" 200 "las $(wc -l < "$trabajo/codigos") consultas hechas durante el cambio se atendieron"
igual "$(en_base "select string_agg(estado, ',' order by id) from despliegue_eventos where version = '8.0.0'")" preparando,migrando,verificando,instalada "SOREN muestra los pasos reales"
igual "$(en_base "select count(*) > 0 and bool_and(respaldo is not null) from despliegue_eventos where version = '8.0.0' and estado <> 'preparando'")" t "el respaldo previo queda registrado"

correr ./revertir.sh; igual "$r $(version_viva) $(ultimo)" "0 $ULTIMA revertida" "una persona puede volver a la versión anterior"
correr ./actualizar.sh --automatica; igual "$r $(version_viva)" "0 $ULTIMA" "lo revertido no se reinstala solo"
correr ./actualizar.sh; igual "$r $(version_viva)" "0 8.0.0" "una persona sí puede volver a instalarla"

fi

if [ "$parte" = fallas ]; then
# Versión rota: vuelve sola, y el modo automático no insiste.
sed -i -e 's/^ACTUALIZACION=.*/ACTUALIZACION=automatica/' -e 's/^ACTUALIZACION_HORARIO=.*/ACTUALIZACION_HORARIO=00:00-24:00/' "$trabajo/env"
lanzar 8.0.1 "" "RUN echo 'process.exit(1)' > server.js"; correr ./actualizar.sh --automatica
igual "$r $(ultimo) $(version_viva) $(codigo "$G/api/salud/listo")" "1 revertida $actual 200" "si la versión nueva no responde, vuelve a la anterior"
n="$(wc -l < "$SOREN_ESTADO/historial.jsonl")"; correr ./actualizar.sh --automatica; igual "$r $(wc -l < "$SOREN_ESTADO/historial.jsonl")" "0 $n" "no la vuelve a intentar sola"
migradas="$(en_base 'select count(*) from drizzle.__drizzle_migrations')"
lanzar 8.0.2 "ALTER TABLE no_existe ADD COLUMN x int;"; correr ./actualizar.sh --automatica
igual "$r $(ultimo) $(version_viva) $(en_base 'select count(*) from drizzle.__drizzle_migrations')" "1 revertida $actual $migradas" "una migración que falla no deja cambios"

# Un error no previsto y una orden de detenerse.
(cd "$trabajo/fuente"; echo a > nuevo.txt; git add nuevo.txt); echo b > "$servidor/nuevo.txt"; lanzar 8.0.4; correr ./actualizar.sh; rm "$servidor/nuevo.txt"
igual "$r $(ultimo) $(version_viva) $(docker compose ps -q --status running worker | wc -l)" "1 fallida $actual 1" "un error no previsto deja SOREN completo como estaba"
lanzar 8.0.5 "SELECT pg_sleep(4);"; setsid ./actualizar.sh > "$trabajo/ultimo" 2>&1 & uno=$!
until [ "$(ultimo)" = migrando ]; do sleep 0.2; done; sleep 1; kill -TERM $uno; kill -HUP $uno; r=0; wait $uno || r=$?
igual "$r $(ultimo) $(version_viva)" "0 instalada 8.0.5" "una migración iniciada termina aunque se cierre la sesión"; actual=8.0.5

# Artefactos que no corresponden.
lanzar 8.0.6; jq '.digest = "sha256:" + ("0" * 64)' "$web/manifiestos/8.0.6.json" > "$trabajo/m"; cp "$web/manifiestos/8.0.6.json" "$trabajo/bueno"; cp "$trabajo/m" "$web/manifiestos/8.0.6.json"
correr ./actualizar.sh; igual "$r $(ultimo) $(version_viva)" "1 fallida $actual" "rechaza una imagen que no existe"
jq --slurpfile v "$web/manifiestos/8.0.4.json" '.digest = $v[0].digest' "$trabajo/bueno" > "$web/manifiestos/8.0.6.json"; correr ./actualizar.sh; igual "$r $(grep -c "no corresponde al manifiesto" "$trabajo/ultimo")" "1 1" "rechaza una imagen de otra versión"
jq '.revision = "'"$(git rev-parse "v$ULTIMA")"'"' "$trabajo/bueno" > "$web/manifiestos/8.0.6.json"; correr ./actualizar.sh; igual "$r $(grep -c "no está en la rama principal" "$trabajo/ultimo")" "1 1" "rechaza un commit que no es el de la entrega"
jq '.imagen = "otro.ejemplo/soren"' "$trabajo/bueno" > "$web/manifiestos/8.0.6.json"; correr ./actualizar.sh; igual "$r $(cat "$trabajo/ultimo")" "1 El manifiesto no es válido para este repositorio." "rechaza un manifiesto de otro origen"

fi

if [ "$parte" = incompatibles ]; then
# Cambio incompatible: exige ventana, y después de migrar no se vuelve atrás ni se restaura nada.
en_base "insert into organizaciones (nombre) values ('Antes de actualizar')"
sed -i 's/^ACTUALIZACION=.*/ACTUALIZACION=automatica/' "$trabajo/env"
lanzar 9.0.0 "-- incompatible: arnés\nCREATE TABLE prueba_b (id int);" "RUN echo 'process.exit(1)' > server.js" "Cambia la estructura"; conservar 9.0.0
correr ./actualizar.sh; igual "$r $(version_viva)" "3 $actual" "sin ventana no instala un cambio incompatible"
correr ./actualizar.sh --automatica; correr ./actualizar.sh --automatica; igual "$r $(version_viva) $(grep -c '"estado":"disponible".*"version":"9.0.0"' "$SOREN_ESTADO/historial.jsonl")" "0 $actual 1" "el modo automático solo avisa, y una vez"
correr ./actualizar.sh --ventana; igual "$r $(ultimo) $(en_base "select count(*) from organizaciones where nombre = 'Antes de actualizar'")" "1 fallida 1" "si falla después de migrar se detiene, sin restaurar datos"
grep -q "requiere una persona" "$trabajo/ultimo" && bien "y lo dice" || mal "mensaje"
correr ./revertir.sh "$actual"; grep -q "no puede trabajar con la base actual" "$trabajo/ultimo" && [ $r = 1 ] && bien "tampoco deja revertir a mano" || mal "reversión incompatible"
lanzar 9.0.1; echo "$(jq -r .digest "$web/manifiestos/9.0.1.json") migrando" > "$SOREN_ESTADO/en_curso"
correr ./actualizar.sh; igual "$r $(ultimo) $(version_viva) $(codigo "$G/api/salud/listo")" "0 instalada 9.0.1 200" "una corrección hacia adelante recupera el servicio"
grep -q "se interrumpió mientras estaba migrando" "$SOREN_ESTADO/historial.jsonl" && bien "un intento interrumpido queda registrado" || mal "interrupción"
fi
igual "$(en_base 'select count(*) from despliegue_eventos')" "$(wc -l < "$SOREN_ESTADO/historial.jsonl")" "SOREN y el servidor tienen el mismo historial"
echo "Entregas comprobadas en $SECONDS s"
