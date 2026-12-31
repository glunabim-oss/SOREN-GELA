#!/usr/bin/env bash
# Uso: revertir.sh [versión]   (por defecto, la anterior)
# Vuelve a una imagen que ya está en el servidor. NO deshace migraciones ni datos: antes comprueba que esa versión pueda
# trabajar con la base actual y, si no puede, se detiene.
source "$(dirname "$0")/comun.sh"; exclusivo
actual="$(valor VERSION)"; read -r destino revision < <(cat .version-anterior 2>/dev/null || echo) || true
[ -z "${1:-}" ] || { destino="$1"; revision=""; }
[ -n "$destino" ] || { echo "No hay una versión anterior registrada. Indica una: docker images soren" >&2; exit 1; }
docker image inspect "soren:$destino" > /dev/null 2>&1 || { echo "La imagen soren:$destino no está en este servidor." >&2; exit 1; }
revision="${revision:-$(docker image inspect -f '{{index .Config.Labels "org.opencontainers.image.revision"}}' "soren:$destino")}"
en() { docker run --rm --network none --entrypoint sh "soren:$1" -c "$2"; }
nuevas="$(comm -13 <(en "$destino" 'ls migraciones | grep "\.sql$"' | sort) <(en "$actual" 'ls migraciones | grep "\.sql$"' | sort))"
if [ -n "$nuevas" ]; then
  echo "Migraciones que quedan aplicadas:"; echo "$nuevas"
  incompatibles="$(en "$actual" "cd migraciones && grep -l '^-- *incompatible:' ${nuevas//$'\n'/ } || true")"
  if [ -n "$incompatibles" ]; then echo "$destino no puede trabajar con la base actual por: $incompatibles. Sigue docs/procedimientos/restauracion.md; restaurar pierde lo registrado después del respaldo." >&2; exit 1; fi
fi
export VERSION="$destino" REVISION="$revision"
# Sin «migrar»: los privilegios y tablas de la base quedan como están.
docker compose up -d --no-build --no-deps gestion portal worker
esperar_sanos || { echo "$destino tampoco responde. El problema puede no ser la versión: sigue docs/procedimientos/caida-del-servicio.md" >&2; exit 1; }
poner VERSION "$destino"; poner REVISION "$revision"; printf '%s \n' "$actual" > .version-anterior
echo "SOREN volvió a $destino."
