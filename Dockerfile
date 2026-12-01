# ---- Stage 1: Build native dependencies (better-sqlite3) ----
FROM node:22-bookworm-slim AS builder
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*
COPY app/package.json app/package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# ---- Stage 2: Minimal production runtime ----
FROM node:22-bookworm-slim AS runner
WORKDIR /app
RUN useradd --system --uid 10001 survey && mkdir -p /data && chown survey:survey /data
COPY --from=builder --chown=root:root /app/node_modules ./node_modules
COPY --chown=root:root app/ ./
USER survey
ENV NODE_ENV=production DATA_DIR=/data PORT=3000
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/config').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
