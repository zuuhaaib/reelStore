# Payment service (separate app). Build from the repo root so the workspace lockfile is available:
#   docker build -f payment/Dockerfile -t reelstore-payment .
#   docker run -p 4000:4000 reelstore-payment
FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production PORT=4000
COPY package.json package-lock.json ./
COPY server/package.json server/
COPY web/package.json web/
COPY payment/package.json payment/
RUN npm ci --omit=dev -w payment && npm cache clean --force
COPY payment/src payment/src
USER node
EXPOSE 4000
CMD ["node", "payment/src/index.ts"]
