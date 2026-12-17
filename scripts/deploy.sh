#!/usr/bin/env bash
# Despliegue en el VPS: ejecutar dentro de la carpeta de la app.
#   bash scripts/deploy.sh
set -euo pipefail
cd "$(dirname "$0")/.."

echo "→ Actualizando código"
git pull --ff-only

echo "→ Dependencias"
npm ci

echo "→ Migraciones de base de datos"
set -a; source .env; set +a
npx drizzle-kit migrate

echo "→ Build"
npm run build

echo "→ Reinicio"
pm2 reload ecosystem.config.cjs --update-env || pm2 start ecosystem.config.cjs
pm2 save
echo "✓ Matrix desplegado"
