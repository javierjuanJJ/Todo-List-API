# syntax=docker/dockerfile:1

# ---------- Base ----------
FROM node:22-bookworm-slim AS base
ENV NPM_CONFIG_LOGLEVEL=error
WORKDIR /usr/src/app
RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl ca-certificates curl \
    && rm -rf /var/lib/apt/lists/*

# ---------- Dependencias (todas, incluye prisma CLI) ----------
FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci

# ---------- Generar el cliente Prisma ----------
FROM deps AS prisma-generate
COPY prisma ./prisma
RUN npx prisma generate

# ---------- Imagen de migraciones (one-shot: prisma migrate deploy) ----------
FROM deps AS migrate
COPY prisma ./prisma
COPY . .
RUN npx prisma generate
CMD ["npx", "prisma", "migrate", "deploy"]

# ---------- Dependencias de produccion ----------
FROM deps AS prod-deps
RUN npm prune --omit=dev

# ---------- Runner ----------
FROM base AS runner
ENV NODE_ENV=production \
    PORT=3000
COPY --from=prod-deps /usr/src/app/node_modules ./node_modules
COPY --from=prisma-generate /usr/src/app/node_modules/.prisma ./node_modules/.prisma
COPY --from=prisma-generate /usr/src/app/node_modules/@prisma/client ./node_modules/@prisma/client
COPY package.json ./
COPY prisma ./prisma
COPY app.js config.js db.js ./
COPY routes ./routes
COPY controllers ./controllers
COPY middlewares ./middlewares
COPY models ./models
COPY schemas ./schemas

USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD curl -fsS http://127.0.0.1:${PORT}/health || exit 1
CMD ["node", "app.js"]
