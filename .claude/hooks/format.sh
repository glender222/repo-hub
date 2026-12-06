#!/usr/bin/env bash
# Formatea con el prettier del proyecto (sin red) el archivo recién editado.
set -uo pipefail
FILE_PATH=$(jq -r '.tool_input.file_path // empty')
cd "$CLAUDE_PROJECT_DIR" || exit 0
[ -f package.json ] || exit 0
[ -n "$FILE_PATH" ] || exit 0
pnpm exec prettier --write --ignore-unknown "$FILE_PATH" >/dev/null 2>&1 || true
exit 0
