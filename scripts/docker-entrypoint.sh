#!/bin/sh
set -eu

if [ -n "${DATABASE_URL:-}" ]; then
  if [ "${RUN_DB_PUSH:-true}" = "true" ]; then
    echo "Running Prisma db push..."
    npx prisma db push
  fi

  if [ "${RUN_DB_SEED:-false}" = "true" ]; then
    echo "Running database seed..."
    npm run db:seed
  fi
fi

exec "$@"
