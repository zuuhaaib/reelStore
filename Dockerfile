# Reel Store main app: the Express API and the built React site, served together on one port.
#   docker build -t reelstore .
#   docker run -p 3000:3000 -e SESSION_SECRET=some-long-random-string -v reelstore-data:/data reelstore
# The payment service has its own image (payment/Dockerfile); docker-compose.yml runs both.

# ---- 1. Build the React site ----
FROM node:24-slim AS web
WORKDIR /app
# Manifests first, so the npm ci layer is cached until dependencies change.
COPY package.json package-lock.json ./
COPY server/package.json server/
COPY web/package.json web/
COPY payment/package.json payment/
RUN npm ci
COPY web web
RUN npm run build -w web

# ---- 2. Runtime: server source + production dependencies only ----
FROM node:24-slim
WORKDIR /app
# Node 24 runs the .ts files directly (type stripping), so there is no server build step.
ENV NODE_ENV=production PORT=3000 DB_PATH=/data/estore.db
COPY package.json package-lock.json ./
COPY server/package.json server/
COPY web/package.json web/
COPY payment/package.json payment/
RUN npm ci --omit=dev -w server && npm cache clean --force
COPY server/src server/src
# app.ts serves ../../web/dist (relative to server/src), i.e. /app/web/dist.
COPY --from=web /app/web/dist web/dist
# SQLite file lives in /data: mount a volume there to keep orders and accounts across restarts.
RUN mkdir -p /data && chown node:node /data
USER node
EXPOSE 3000
CMD ["node", "server/src/index.ts"]
