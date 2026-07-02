FROM node:18-alpine AS deps
WORKDIR /app
COPY package*.json ./
RUN --mount=type=cache,target=/root/.npm npm ci

FROM node:18-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# NEXT_PUBLIC_* 必须在 build time 就被 Next 内联进 bundle，runtime 设无效。
# compose 通过 build.args 传入对应的 host-visible API base URL。
ARG NEXT_PUBLIC_API_URL=http://localhost:8080
ARG NEXT_PUBLIC_HOCUSPOCUS_URL=ws://localhost:1234
ARG NEXT_PUBLIC_DEFAULT_LOGIN_EMAIL=admin@codescalpel.local
ARG NEXT_PUBLIC_DEFAULT_LOGIN_PASSWORD=Admin123456!
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_HOCUSPOCUS_URL=$NEXT_PUBLIC_HOCUSPOCUS_URL
ENV NEXT_PUBLIC_DEFAULT_LOGIN_EMAIL=$NEXT_PUBLIC_DEFAULT_LOGIN_EMAIL
ENV NEXT_PUBLIC_DEFAULT_LOGIN_PASSWORD=$NEXT_PUBLIC_DEFAULT_LOGIN_PASSWORD
ENV NEXT_TELEMETRY_DISABLED=1
RUN --mount=type=cache,target=/root/.npm \
    --mount=type=cache,target=/app/.next/cache \
    npm run build

FROM node:18-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000

COPY --from=builder /app/public ./public
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/.next/standalone ./

EXPOSE 3000

CMD ["node", "server.js"]
