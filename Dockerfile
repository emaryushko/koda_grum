# Multi-stage build for Amvera Cloud.
# Frontend (web/dist) is served as static files by the Express server (single container, single port).
# The database is external: its connection string comes from the DATABASE_URL env variable.

# ---------- build ----------
FROM node:20-alpine AS build

WORKDIR /app

# Manifests first to keep the dependency layer cached
COPY package.json package-lock.json ./
COPY server/package.json server/package.json
COPY web/package.json web/package.json
RUN npm ci

COPY server ./server
COPY web ./web

# Prisma client must be generated before tsc (server code imports @prisma/client types)
RUN npx prisma generate --schema=server/prisma/schema.prisma \
  && npm run build

# ---------- runtime ----------
FROM node:20-alpine AS runtime

ENV NODE_ENV=production \
    PORT=3000

WORKDIR /app

# openssl is required by the Prisma query engine on Alpine
RUN apk add --no-cache openssl dumb-init

COPY package.json package-lock.json ./
COPY server/package.json server/package.json
COPY web/package.json web/package.json
RUN npm ci --omit=dev && npm cache clean --force

COPY server/prisma ./server/prisma
RUN npx prisma generate --schema=server/prisma/schema.prisma

COPY --from=build /app/server/dist ./server/dist
COPY --from=build /app/web/dist ./web/dist
COPY docker/entrypoint.sh /usr/local/bin/entrypoint.sh
RUN chmod +x /usr/local/bin/entrypoint.sh

EXPOSE 3000

ENTRYPOINT ["dumb-init", "--", "/usr/local/bin/entrypoint.sh"]