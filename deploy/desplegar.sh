#!/usr/bin/env bash
# Despliega una versión en la VM: pull → migraciones → up.
# Uso (lo llama la CI por SSH):  bash ~/repo-hub/desplegar.sh <sha>
# Volver atrás:                  bash ~/repo-hub/desplegar.sh "$(grep ^PREV_IMAGE_TAG= ~/repo-hub/.env | cut -d= -f2)"
set -euo pipefail

TAG="${1:?Uso: desplegar.sh <tag de la imagen>}"
cd "$(dirname "$0")"

poner() { # poner CLAVE VALOR en .env (reemplaza o agrega)
  if grep -q "^$1=" .env; then sed -i "s|^$1=.*|$1=$2|" .env; else echo "$1=$2" >>.env; fi
}

ANTERIOR="$(grep '^IMAGE_TAG=' .env | cut -d= -f2 || true)"
poner IMAGE_TAG "$TAG"
[ -n "$ANTERIOR" ] && [ "$ANTERIOR" != "$TAG" ] && poner PREV_IMAGE_TAG "$ANTERIOR"

echo "→ Descargando ghcr.io/glender222/repo-hub:$TAG"
docker compose pull app

echo "→ Base de datos"
docker compose up -d --wait db

echo "→ Migraciones (antes de levantar la versión nueva)"
if ! docker compose run --rm --no-deps app node migrate.mjs; then
  echo "✗ Fallaron las migraciones: la versión anterior ($ANTERIOR) sigue corriendo" >&2
  [ -n "$ANTERIOR" ] && poner IMAGE_TAG "$ANTERIOR"
  exit 1
fi

echo "→ Levantando la versión nueva"
docker compose up -d --remove-orphans --wait --wait-timeout 120

echo "→ Health interno"
docker compose exec -T app wget -qO- http://127.0.0.1:3000/api/health
echo
docker image prune -f >/dev/null
echo "✓ Desplegado $TAG"
