#!/usr/bin/env bash
# Uso: actualizar.sh [referencia]   (por defecto, lo que está en el directorio)
# Respalda, construye una imagen identificada por versión, migra y espera a que todo responda. Si algo falla, no insiste: indica cómo volver.
source "$(dirname "$0")/comun.sh"; exclusivo
[ -z "$(git status --porcelain --untracked-files=no)" ] || { echo "Hay cambios sin confirmar: la imagen no correspondería a ningún commit." >&2; exit 1; }
[ -z "${1:-}" ] || git checkout --quiet --detach "$1"
revision="$(git rev-parse HEAD)"; version="$(git describe --tags --exact-match 2>/dev/null || date -u +%Y%m%d)-${revision:0:8}"; anterior="$(valor VERSION)"
libres="$(df --output=avail -BM . | tail -1 | tr -dc 0-9)"; [ "$libres" -ge 3000 ] || { echo "Quedan $libres MB de disco; se necesitan al menos 3000 para construir." >&2; exit 1; }
echo "De $anterior a $version"
if [ -n "$(docker compose ps -q postgres)" ]; then SOREN_SIN_BLOQUEO=1 ./respaldar.sh || { echo "Sin un respaldo correcto no se actualiza." >&2; exit 1; }; fi
revision_anterior="$(valor REVISION)"
export VERSION="$version" REVISION="$revision"   # mandan sobre .env hasta confirmar
docker compose build --quiet migrar
if docker compose up -d && esperar_sanos; then
  poner VERSION "$version"; poner REVISION "$revision"
  if [ "$anterior" != "$version" ]; then printf '%s %s\n' "$anterior" "$revision_anterior" > .version-anterior; fi
  echo "SOREN $version está atendiendo."
else
  printf '%s %s\n' "$anterior" "$revision_anterior" > .version-anterior; poner VERSION "$version"; poner REVISION "$revision"
  echo "La versión $version no quedó sana. Revisa «docker compose logs --tail 100 migrar gestion portal worker» y sigue docs/procedimientos/despliegue-fallido.md (./revertir.sh)." >&2; exit 1
fi
