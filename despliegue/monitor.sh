#!/usr/bin/env bash
# Monitor externo. Debe correr FUERA del VPS de SOREN, por ejemplo cada 5 minutos con cron. Solo lee.
# Necesita URL_GESTION y URL_PORTAL. Opcionales: SOPORTE_TOKEN (estado interno) y AVISOS_WEBHOOK (avisa solo al cambiar el estado).
set -uo pipefail; set -f   # sin expandir «*»: una opción mal escrita no puede convertirse en otra dirección
: "${URL_GESTION:?}" "${URL_PORTAL:?}"
case "$URL_GESTION$URL_PORTAL" in *[[:space:]]*) echo "Las direcciones no pueden llevar espacios" >&2; exit 2;; esac
case "$URL_GESTION" in https://*) ;; *) echo "URL_GESTION debe usar https: el token de soporte viaja en la petición" >&2; exit 2;; esac
read -ra opciones <<< "${CURL_OPCIONES:-}"; pedir() { curl -s --proto '=https' ${opciones[@]+"${opciones[@]}"} "$@"; }
estado="${MONITOR_ESTADO:-$HOME/.soren-monitor}"; problemas=()
probar() { # nombre url
  local r; r="$(pedir -o /dev/null -m 15 -w '%{http_code} %{time_total}' "$2")"; local codigo="${r%% *}" t="${r##* }"
  [ "$codigo" = 200 ] || { sleep "${MONITOR_REINTENTO:-20}"; codigo="$(pedir -o /dev/null -m 15 -w '%{http_code}' "$2")"; }
  [ "$codigo" = 200 ] || problemas+=("$1 no responde bien (código $codigo)")
  awk "BEGIN{exit !($t > 5)}" && problemas+=("$1 tardó más de 5 s")
  echo "$1: $codigo en $t s"
}
certificado() {
  local host puerto fin dias; host="$(sed -E 's#https?://([^/:]+).*#\1#' <<< "$1")"; puerto="$(sed -nE 's#https?://[^/:]+:([0-9]+).*#\1#p' <<< "$1")"
  fin="$(timeout 15 openssl s_client -servername "$host" -connect "${MONITOR_CONECTAR:-$host}:${puerto:-443}" < /dev/null 2>/dev/null | openssl x509 -noout -enddate 2>/dev/null | cut -d= -f2)"
  [ -n "$fin" ] || { problemas+=("No se pudo leer el certificado de $host"); return; }
  dias=$(( ($(date -d "$fin" +%s) - $(date +%s)) / 86400 )); echo "Certificado de $host: $dias días"
  [ "$dias" -ge "${MONITOR_DIAS_CERTIFICADO:-14}" ] || problemas+=("El certificado de $host vence en $dias días")
}
probar "Gestión" "$URL_GESTION/api/salud/listo"; probar "Portal" "$URL_PORTAL/api/salud/listo"
pedir -f -o /dev/null -m 15 "$URL_GESTION/api/salud" || problemas+=("Gestión está degradada (base o almacenamiento)")
certificado "$URL_GESTION"; certificado "$URL_PORTAL"
if [ -n "${SOPORTE_TOKEN:-}" ]; then
  # La cabecera va por la entrada estándar: así el token no aparece en la lista de procesos.
  detalle="$(pedir -f -m 20 -H @- "$URL_GESTION/api/salud/detalle" <<< "Authorization: Bearer $SOPORTE_TOKEN")" || { detalle=""; problemas+=("No se pudo leer el estado interno"); }
  while IFS= read -r c; do [ -z "$c" ] || problemas+=("$c"); done < <(grep -o '"codigo":"[a-z_]*"' <<< "$detalle" | cut -d'"' -f4)
fi
ahora="$(printf '%s\n' ${problemas[@]+"${problemas[@]}"} | sed -E 's/[0-9]+ días/días/' | sort)"; antes="$(cat "$estado" 2>/dev/null || true)"
printf '%s\n' ${problemas[@]+"${problemas[@]}"}
if [ "$ahora" != "$antes" ] && [ -n "${AVISOS_WEBHOOK:-}" ]; then
  texto="$([ ${#problemas[@]} -gt 0 ] && printf 'SOREN, monitor externo: %s. ' "${problemas[@]}" || echo "SOREN, monitor externo: recuperado.")"
  printf '{"text":"%s"}' "$(tr -d '"\\\n' <<< "$texto")" | curl -sf -o /dev/null -m 15 -H 'Content-Type: application/json' -d @- "$AVISOS_WEBHOOK" || { echo "No se pudo avisar" >&2; exit 2; }
fi
printf '%s' "$ahora" > "$estado"
[ ${#problemas[@]} -eq 0 ]
