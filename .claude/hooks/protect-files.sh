#!/usr/bin/env bash
# Bloquea la edición de archivos sensibles. Compara el nombre exacto del archivo
# (así .env.example sí se puede editar) y cualquier ruta dentro de .git/.
set -euo pipefail
FILE_PATH=$(jq -r '.tool_input.file_path // empty')
[ -z "$FILE_PATH" ] && exit 0
NAME=$(basename -- "$FILE_PATH")
case "$NAME" in
  .env | .env.local | .env.production | pnpm-lock.yaml)
    echo "Bloqueado: $FILE_PATH es un archivo protegido ($NAME)" >&2
    exit 2
    ;;
esac
case "/$FILE_PATH/" in
  */.git/*)
    echo "Bloqueado: $FILE_PATH está dentro de .git/" >&2
    exit 2
    ;;
esac
exit 0
