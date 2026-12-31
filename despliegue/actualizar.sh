#!/usr/bin/env bash
# Instala una versión publicada de SOREN. No construye nada: usa la imagen exacta que se probó en GitHub.
#   actualizar.sh [versión]              la indicada o la última publicada
#   actualizar.sh --ventana [versión]    autoriza una entrega que exige detener SOREN o que no permite volver atrás
#   actualizar.sh --automatica           lo que ejecuta el temporizador; respeta ACTUALIZACION y su horario
source "$(dirname "$0")/comun.sh"
API="${ENTREGAS_API:-https://api.github.com/repos/glunabim-oss/SOREN-GELA}"; REGISTRO="${ENTREGAS_IMAGEN:-ghcr.io/glunabim-oss/soren-gela}"
# Con ENTREGAS_TOKEN (solo lectura) funciona aunque el repositorio sea privado. No aparece en la lista de procesos ni en el registro.
pedir() {
  local p='=https'; [[ "$1" != http://127.0.0.1:* ]] || p='=http'
  curl -fsSL --proto "$p" --max-time 30 --retry 2 -H "User-Agent: soren-despliegue" -H @<([ -z "${ENTREGAS_TOKEN:-}" ] || printf 'Authorization: Bearer %s' "$ENTREGAS_TOKEN") "${@:2}" "$1"
}

leer_entrega() {
  local r m; r="$(pedir "$API/releases/$([ -n "$1" ] && echo "tags/v$1" || echo latest)")" || { echo "No se pudo consultar la entrega${1:+ $1}. Puede que aún no exista ninguna publicada." >&2; return 1; }
  m="$(pedir "$(jq -r '.assets[] | select(.name == "manifiesto.json") | .url' <<< "$r")" -H "Accept: application/octet-stream")" || { echo "La entrega no tiene manifiesto." >&2; return 1; }
  # Solo se acepta este repositorio, esta imagen y un manifiesto que corresponda a su Release.
  jq -e --arg registro "$REGISTRO" --argjson r "$r" '.formato == 1 and .imagen == $registro and (.version | test("^[0-9]+\\.[0-9]+\\.[0-9]+$")) and (.revision | test("^[0-9a-f]{40}$")) and (.digest | test("^sha256:[0-9a-f]{64}$")) and $r.tag_name == "v" + .version and ($r.draft or $r.prerelease | not)' <<< "$m" > /dev/null || { echo "El manifiesto no es válido para este repositorio." >&2; return 1; }
  version="$(jq -r .version <<< "$m")"; revision="$(jq -r .revision <<< "$m")"; digest="$(jq -r .digest <<< "$m")"; imagen="$REGISTRO@$digest"; manifiesto="$m"
}
en_horario() {
  local d h a; a="$(TZ=America/Santiago date +%H:%M)"; IFS=- read -r d h <<< "$(valor ACTUALIZACION_HORARIO)"
  [[ "$d" =~ ^[0-9]{2}:[0-9]{2}$ && "$h" =~ ^[0-9]{2}:[0-9]{2}$ ]] || return 1
  if [[ "$d" < "$h" ]]; then [[ ! "$a" < "$d" && "$a" < "$h" ]]; else [[ ! "$a" < "$d" || "$a" < "$h" ]]; fi
}
# Avisa una sola vez que hay una versión, y otra si queda programada.
anunciar() { [ "$(cat "$ESTADO/anunciada" 2>/dev/null)" = "$digest $1 $2" ] || { evento "$1" "$2"; echo "$digest $1 $2" > "$ESTADO/anunciada"; }; }
no_reintentar() { echo "$digest" >> "$ESTADO/no_reintentar"; }
terminar() { rm -f "$ESTADO/en_curso"; evento "$1" "$2"; [ "$1" = instalada ]; exit; }
# Si algo no previsto corta el guion, no queda a medias: se aplica la misma regla según hasta dónde llegó.
# shellcheck disable=SC2317,SC2329 # la llama el trap (el número cambia según la versión de shellcheck)
inesperado() {
  [ -f "$ESTADO/en_curso" ] || return 0
  if [ "$(cut -d' ' -f2 "$ESTADO/en_curso")" = preparando ]; then desistir "Un error inesperado detuvo la actualización"; else volver "Un error inesperado detuvo la actualización"; fi
}
en_curso() { echo "$digest $1" > "$ESTADO/en_curso"; evento "$1" "${2:-}"; }
# Antes de migrar no se cambió nada: basta con volver a poner en marcha lo que se haya detenido.
desistir() { [ "$detenida" = no ] || levantar "$imagen_actual" || true; terminar fallida "$1. No se cambió nada."; }
# Después de migrar: se vuelve a la imagen anterior solo si puede trabajar con la base como quedó. Los datos nunca se restauran solos.
volver() {
  no_reintentar
  if [ -z "$instalada" ]; then terminar fallida "$1. Es la primera instalación: no hay una versión anterior a la cual volver"; fi
  if [ "$(aplicadas 2>/dev/null || echo desconocido)" != "$antes" ] && [ -n "$incompatibles" ]; then
    poner SOREN_IMAGEN "$imagen"
    terminar fallida "$1. La versión anterior no puede trabajar con la base ya migrada: requiere una persona. Sigue docs/procedimientos/despliegue-fallido.md"
  fi
  git checkout --quiet --detach "$revision_previa"
  if levantar "$imagen_actual"; then terminar revertida "$1. SOREN sigue en $instalada"; fi
  terminar fallida "$1. Tampoco respondió $instalada: sigue docs/procedimientos/caida-del-servicio.md"
}
# Los tres procesos informaron desde la imagen nueva, y las dos páginas de entrada responden.
comprobar() {
  local n; for _ in $(seq 1 40); do
    n="$(psql_admin -d soren -v v="$version" -v r="$revision" -v desde="$inicio" <<< "select count(distinct tipo) from procesos where version = :'v' and revision = :'r' and detenido_en is null and iniciado_en >= :'desde'")" || n=0
    [ "$n" = 3 ] && break; sleep 1.5
  done
  [ "$n" = 3 ] || { fallo="Solo $n de 3 procesos informaron la versión nueva"; return 1; }
  docker compose exec -T gestion node -e "fetch('http://127.0.0.1:3000/ingresar').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))" || { fallo="La página de ingreso no responde"; return 1; }
  docker compose exec -T portal node -e "fetch('http://127.0.0.1:3000/portal').then(r=>process.exit(r.status<500?0:1),()=>process.exit(1))" || { fallo="El portal no responde"; return 1; }
}

principal() {
  local ventana=no pedida="" a motivos pendientes libres
  origen=manual; detenida=no; respaldo=""; despliegue="$(cat /proc/sys/kernel/random/uuid)"
  for a in "$@"; do case "$a" in --automatica) origen=automatica ;; --ventana) ventana=si ;; -*) echo "Opción desconocida: $a" >&2; exit 2 ;; *) pedida="${a#v}" ;; esac; done
  # Si otro guion está trabajando, el temporizador simplemente espera a la próxima vez.
  [ $origen = manual ] || si_ocupado=0
  exclusivo
  leer_entrega "$pedida" || exit 1

  imagen_actual="$(valor SOREN_IMAGEN)"; instalada="$(etiqueta "${imagen_actual:-ninguna}" version)"; [ -n "$(docker compose ps -aq gestion)" ] || instalada=""
  if [ -f "$ESTADO/en_curso" ]; then
    evento fallida "El intento anterior se interrumpió mientras estaba $(cut -d' ' -f2 "$ESTADO/en_curso")"; cut -d' ' -f1 "$ESTADO/en_curso" >> "$ESTADO/no_reintentar"; rm "$ESTADO/en_curso"
    despliegue="$(cat /proc/sys/kernel/random/uuid)"
  fi
  if [ -n "$instalada" ]; then
    if [ "$imagen_actual $instalada" = "$imagen $version" ]; then echo "SOREN $version ya está instalada."; exit 0; fi
    if [ "$instalada" = "$version" ] && [ "$imagen_actual" != soren:local ]; then echo "La versión $version instalada no es la imagen publicada con ese número. No se cambia nada." >&2; exit 1; fi
    if [ "$instalada" != local ] && mayor "$instalada" "$version"; then echo "Está instalada $instalada, posterior a $version. Para volver atrás usa ./revertir.sh" >&2; [ $origen = manual ] && exit 1; exit 0; fi
  fi
  # Motivos declarados en las entregas que se saltan o en migraciones que impiden volver.
  motivos="$(jq -r --arg v "$instalada" '.ventanas[] | [.version, .motivo] | @tsv' <<< "$manifiesto" | while IFS=$'\t' read -r v m; do if [ -n "$instalada" ] && mayor "$v" "$instalada"; then echo "$m"; fi; done | paste -sd';')"
  if [ -n "$instalada" ] && [ -z "$motivos" ]; then motivos="$(jq -r '.esquema.incompatibles[]' <<< "$manifiesto" | { grep -vxFf <(migraciones_de "$imagen_actual") || true; } | paste -sd' ')"; fi

  if [ $origen = automatica ]; then
    if grep -qxF "$digest" "$ESTADO/no_reintentar" 2>/dev/null; then exit 0; fi
    if [ -n "$motivos" ]; then anunciar disponible "Necesita una ventana y una persona: $motivos"; exit 0; fi
    if [ "$(valor ACTUALIZACION)" != automatica ] || [ -z "$instalada" ]; then anunciar disponible "Para instalarla: ./actualizar.sh"; exit 0; fi
    if ! en_horario; then anunciar programada "Se instalará entre $(valor ACTUALIZACION_HORARIO), hora de Chile"; exit 0; fi
    # Un tropiezo pasajero, como la red, se reintenta en la próxima vuelta; al tercero espera a una persona.
    echo "$digest" >> "$ESTADO/intentos"; [ "$(grep -cxF "$digest" "$ESTADO/intentos")" -lt 3 ] || no_reintentar
  elif [ -n "$motivos" ] && [ $ventana = no ]; then
    echo "SOREN $version necesita una ventana de mantenimiento: $motivos" >&2; echo "Avisa a las personas y ejecuta: ./actualizar.sh --ventana $version" >&2; exit 3
  fi

  trap inesperado EXIT
  en_curso preparando "De ${instalada:-ninguna} a $version"
  [ -z "$(git status --porcelain --untracked-files=no)" ] || desistir "Hay archivos modificados en el servidor"
  libres="$(df --output=avail -BM . | tail -1 | tr -dc 0-9)"; [ "$libres" -ge "${ESPACIO_MINIMO_MB:-3000}" ] || desistir "Quedan $libres MB de disco"
  git fetch --quiet --tags origin main || desistir "No se pudo consultar el repositorio"
  # La versión, el commit y la rama principal deben coincidir.
  if [ "$(git rev-parse "refs/tags/v$version^{commit}" 2>/dev/null)" != "$revision" ] || ! git merge-base --is-ancestor "$revision" origin/main; then desistir "El commit de la entrega no está en la rama principal"; fi
  docker pull --quiet "$imagen" > /dev/null || desistir "No se pudo descargar la imagen"
  [ "$(etiqueta "$imagen" version) $(etiqueta "$imagen" revision)" = "$version $revision" ] || desistir "La imagen no corresponde al manifiesto"
  docker tag "$imagen" "$NOMBRE:$version" || desistir "No se pudo guardar la imagen"
  incompatibles=""; pendientes=""
  if [ -n "$instalada" ]; then
    pendientes="$(agrega "$imagen" "$imagen_actual" | paste -sd' ')"; incompatibles="$(impiden_volver "$imagen" "$imagen_actual")"
    [ -z "$incompatibles" ] || [ $ventana = si ] || desistir "Trae una migración incompatible que el manifiesto no declara"
    # Con ventana se detiene primero: el respaldo queda con todo y restaurarlo no perdería nada.
    if [ $ventana = si ]; then detenida=si; docker compose stop gestion portal worker > /dev/null 2>&1; fi
    SOREN_SIN_BLOQUEO=1 ./respaldar.sh > "$ESTADO/respaldo.log" 2>&1 || desistir "Sin un respaldo correcto no se actualiza"
    respaldo="$(find "${RESPALDO_DIRECTORIO:-$PWD/respaldos}" -maxdepth 1 -name 'soren-*.dump' -printf '%f\n' | sort | tail -1)"
    # El worker termina lo que tiene entre manos. Lo que quede a medias se retoma una sola vez.
    docker compose stop worker > /dev/null 2>&1; detenida=si
  fi

  revision_previa="$(git rev-parse HEAD)"; antes="$(aplicadas 2>/dev/null || echo 0)"; inicio="$(date -u +%FT%TZ)"; fallo=""
  git checkout --quiet --detach "$revision"
  # Desde aquí no se interrumpe: cerrar la sesión SSH o detener el servicio no deja una migración sin supervisión.
  trap '' HUP INT TERM
  # La versión nueva puede necesitar una clave interna que antes no existía.
  ./preparar-env.sh "$ENV" > /dev/null || volver "No se pudo completar la configuración"
  en_curso migrando "${pendientes:-Sin migraciones nuevas}"
  export SOREN_IMAGEN="$imagen"
  docker compose run --rm -T --quiet-pull migrar > "$ESTADO/migracion.log" 2>&1 < /dev/null || { tail -5 "$ESTADO/migracion.log" >&2; volver "La migración no se aplicó"; }
  en_curso verificando
  levantar "$imagen" || volver "La versión nueva no respondió"
  comprobar || volver "$fallo"
  poner SOREN_IMAGEN "$imagen"; [ -z "$instalada" ] || echo "$imagen_actual $revision_previa" > "$ESTADO/anterior"
  terminar instalada "SOREN $version está atendiendo"
}
# Se lee completo antes de empezar: el propio guion puede cambiar al pasar de una versión a otra.
principal "$@"
# shellcheck disable=SC2317
exit # no sigue leyendo un archivo que ya cambió
