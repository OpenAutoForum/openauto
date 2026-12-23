# Open Auto demo server. Build: docker build -t openauto .
# Run:   docker run -p 3200:3200 -e BASE_URL=https://your.public.host -e JWT_SECRET=$(openssl rand -hex 32) openauto

FROM node:24.24.0-alpine AS build
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable
WORKDIR /repo
COPY . .
RUN pnpm install --frozen-lockfile \
 && pnpm build \
 && pnpm deploy --legacy --filter @openautoforum/cli --prod /app

FROM node:24.24.0-alpine
ENV NODE_ENV=production PORT=3200
WORKDIR /app
COPY --from=build --chown=node:node /app ./
USER node
EXPOSE 3200
# PORT, PACK, BASE_URL and JWT_SECRET come from the environment (see `openauto --help`).
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 3200) + '/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "dist/bin.js", "start", "--host", "0.0.0.0"]
