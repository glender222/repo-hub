#!/usr/bin/env bash
# Bloquea comandos destructivos: push forzado (--force, --force-with-lease, -f
# en cualquier posición o combinado como -uf, o refspec +rama), reset --hard y rm -rf /.
# Las banderas de force se buscan solo dentro del tramo del push (entre ; & | o
# saltos de línea), para no confundir el -f de otros comandos (pkill -f, curl -fsS).
set -uo pipefail
CMD=$(jq -r '.tool_input.command // empty')
[ -z "$CMD" ] && exit 0
while IFS= read -r TRAMO; do
  if echo "$TRAMO" | grep -qE '(^|[[:space:]])git([[:space:]]+[^[:space:]]+)*[[:space:]]+push([[:space:]]|$)' &&
     echo "$TRAMO" | grep -qE '[[:space:]](--force(-with-lease)?(=[^[:space:]]*)?|-[a-zA-Z]*f[a-zA-Z]*)([[:space:]]|$)|[[:space:]]\+[^[:space:]]+'; then
    echo "Bloqueado: push forzado ($TRAMO)" >&2
    exit 2
  fi
done < <(printf '%s\n' "$CMD" | tr ';&|' '\n\n\n')
if echo "$CMD" | grep -qE 'git[[:space:]]+reset[[:space:]]+(.*[[:space:]])?--hard|rm[[:space:]]+-[a-zA-Z]*r[a-zA-Z]*f?[a-zA-Z]*[[:space:]]+/([[:space:]]|$)|rm[[:space:]]+-[a-zA-Z]*f[a-zA-Z]*r[a-zA-Z]*[[:space:]]+/([[:space:]]|$)'; then
  echo "Bloqueado: comando peligroso ($CMD)" >&2
  exit 2
fi
exit 0
