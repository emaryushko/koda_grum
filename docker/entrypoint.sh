#!/bin/sh
set -e

# Apply pending migrations to the external PostgreSQL before serving traffic.
# Fails fast on a bad DATABASE_URL so Amvera reports a broken deploy instead of a silent 500.
echo "Applying database migrations..."
npx prisma migrate deploy --schema=/app/server/prisma/schema.prisma

echo "Starting API and static frontend on port ${PORT:-3000}..."
exec node /app/server/dist/index.js