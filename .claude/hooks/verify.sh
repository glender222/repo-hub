#!/usr/bin/env bash
# El agente no termina hasta que pasen el typecheck y los tests.
set -uo pipefail
INPUT=$(cat)
if [ "$(echo "$INPUT" | jq -r '.stop_hook_active')" = "true" ]; then
  exit 0
fi
cd "$CLAUDE_PROJECT_DIR" || exit 0
[ -f package.json ] || exit 0
if ! OUT=$( (pnpm -s typecheck && pnpm -s test) 2>&1 ); then
  echo "Antes de terminar, corrige esto:" >&2
  echo "$OUT" | tail -40 >&2
  exit 2
fi
exit 0
