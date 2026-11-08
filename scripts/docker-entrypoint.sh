#!/bin/sh
set -eu

# The compose file mounts a named volume here. Creating it explicitly makes a
# bind mount or a first run with an empty volume behave the same way.
mkdir -p /app/data

echo "[katha] Applying the Prisma schema..."
if [ "${PRISMA_ACCEPT_DATA_LOSS:-false}" = "true" ]; then
  npx prisma db push --skip-generate --accept-data-loss
else
  npx prisma db push --skip-generate
fi

if [ "${SEED_DEMO:-false}" = "true" ]; then
  echo "[katha] Seeding demo data (this replaces the demo account)..."
  npm run db:seed
fi

echo "[katha] Starting the server on port ${PORT:-3000}..."
exec "$@"
