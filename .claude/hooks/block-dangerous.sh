#!/usr/bin/env bash
# Bloquea comandos destructivos: push forzado (--force, --force-with-lease o -f
# en cualquier posición, también combinado como -uf), reset --hard y rm -rf /.
set -uo pipefail
CMD=$(jq -r '.tool_input.command // empty')
[ -z "$CMD" ] && exit 0
if echo "$CMD" | grep -qE '(^|[;&|[:space:]])git([[:space:]]+[^;&|]*)?[[:space:]]push([[:space:]]|$)' &&
   echo "$CMD" | grep -qE '[[:space:]](--force(-with-lease)?(=[^[:space:]]*)?|-[a-zA-Z]*f[a-zA-Z]*)([[:space:]]|$)|[[:space:]]\+[^[:space:]]+'; then
  echo "Bloqueado: push forzado ($CMD)" >&2
  exit 2
fi
if echo "$CMD" | grep -qE 'git[[:space:]]+reset[[:space:]]+(.*[[:space:]])?--hard|rm[[:space:]]+-[a-zA-Z]*r[a-zA-Z]*f?[a-zA-Z]*[[:space:]]+/([[:space:]]|$)|rm[[:space:]]+-[a-zA-Z]*f[a-zA-Z]*r[a-zA-Z]*[[:space:]]+/([[:space:]]|$)'; then
  echo "Bloqueado: comando peligroso ($CMD)" >&2
  exit 2
fi
exit 0
