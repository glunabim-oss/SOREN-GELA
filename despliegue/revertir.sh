#!/usr/bin/env bash
# Uso: revertir.sh [versión]   (por defecto, la anterior)
# Vuelve a una imagen que ya está en el servidor. NO deshace migraciones ni datos: antes comprueba que esa versión pueda
# trabajar con la base actual y, si no puede, se detiene.
source "$(dirname "$0")/comun.sh"
principal() {
  exclusivo
  local actual destino destino_revision agregadas impiden previa
  actual="$(valor SOREN_IMAGEN)"
  if [ -n "${1:-}" ]; then destino="$(docker image inspect -f '{{if .RepoDigests}}{{index .RepoDigests 0}}{{else}}{{index .RepoTags 0}}{{end}}' "$NOMBRE:${1#v}" 2>/dev/null || true)"; else read -r destino destino_revision < "$ESTADO/anterior" 2>/dev/null || true; fi
  if [ -z "$destino" ] || ! docker image inspect "$destino" > /dev/null 2>&1; then echo "No hay una versión anterior en este servidor. Mira cuáles quedan: docker images $NOMBRE" >&2; exit 1; fi
  destino_revision="${destino_revision:-$(etiqueta "$destino" revision)}"; destino_version="$(etiqueta "$destino" version)"
  agregadas="$(agrega "$actual" "$destino")"; impiden="$(impiden_volver "$actual" "$destino")"
  [ -z "$agregadas" ] || printf 'Migraciones que quedan aplicadas:\n%s\n' "$agregadas"
  if [ -n "$impiden" ]; then echo "$destino_version no puede trabajar con la base actual por: $impiden. Sigue docs/procedimientos/restauracion.md; restaurar pierde lo registrado después del respaldo." >&2; exit 1; fi

  # Se registra sobre la versión que se abandona: es la que deja de estar instalada.
  origen=manual; despliegue="$(cat /proc/sys/kernel/random/uuid)"; version="$(etiqueta "$actual" version)"; revision="$(etiqueta "$actual" revision)"; digest="${actual#*@}"; instalada="$destino_version"
  previa="$(git rev-parse HEAD)"; git checkout --quiet --detach "$destino_revision"
  echo "$digest" >> "$ESTADO/no_reintentar"
  # Sin «migrar»: los privilegios y tablas de la base quedan como están.
  if ! levantar "$destino"; then evento fallida "Al volver a $destino_version, tampoco respondió"; echo "El problema puede no ser la versión: sigue docs/procedimientos/caida-del-servicio.md" >&2; exit 1; fi
  poner SOREN_IMAGEN "$destino"; echo "$actual $previa" > "$ESTADO/anterior"
  evento revertida "Una persona volvió a $destino_version"
}
principal "$@"
# shellcheck disable=SC2317
exit # no sigue leyendo un archivo que ya cambió
