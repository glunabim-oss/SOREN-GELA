#!/usr/bin/env bash
# Publica una imagen ya probada y escribe su manifiesto. No construye. Uso: IMAGEN=ghcr.io/… publicar.sh <imagen local> <manifiesto.json>
# Si la versión ya está en el registro, solo la acepta cuando es del mismo commit: nunca reemplaza contenido.
set -euo pipefail
cd "$(dirname "$0")/.."; local="$1"; salida="$2"; revision="$(git rev-parse HEAD)"; version="$(node -p 'require("./package.json").version')"
dato() { docker image inspect -f "{{index .Config.Labels \"org.opencontainers.image.$2\"}}" "$1"; }
[ "$(dato "$local" version) $(dato "$local" revision)" = "$version $revision" ] || { echo "La imagen no corresponde a la versión $version de este commit." >&2; exit 1; }
destino="$IMAGEN:$version"
if docker pull --quiet "$destino" > /dev/null 2>&1; then
  [ "$(dato "$destino" revision)" = "$revision" ] || { echo "$version ya está publicada con otro commit." >&2; exit 1; }
  echo "$version ya estaba en el registro; se usa esa."
else docker tag "$local" "$destino"; docker push --quiet "$destino" > /dev/null; fi
digest="$(docker image inspect -f '{{range .RepoDigests}}{{println .}}{{end}}' "$destino" | sed -n "s|^$IMAGEN@||p" | head -1)"
REVISION="$revision" DIGEST="$digest" CONSTRUIDA="$(dato "$destino" created)" node scripts/entrega.ts manifiesto > "$salida"
echo "$destino@$digest"
