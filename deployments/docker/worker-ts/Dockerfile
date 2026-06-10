# Production Dockerfile for Code Scalpel TypeScript Worker.
#
# 架构：Go worker 仍负责 PG queue / S3 / Neo4j；Node.js worker 只由
# pkg/analyzer/typescript 作为 subprocess 调用，stdout 输出 IR proto bytes。

# ============================================================================
# Stage 1: TypeScript builder — 编译 Node worker
# ============================================================================
FROM node:22-alpine AS ts-builder

WORKDIR /src/worker-ts

COPY deployments/docker/worker-ts/package*.json ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci

COPY deployments/docker/worker-ts ./
RUN npm run build && npm prune --omit=dev

# ============================================================================
# Stage 2: Go builder — 编译 worker binary
# ============================================================================
FROM golang:1.25.11-bookworm AS go-builder

WORKDIR /app

ENV GOTOOLCHAIN=local
ENV GOPROXY=https://proxy.golang.org,https://goproxy.cn,https://goproxy.io GOSUMDB=off

COPY go.mod go.sum ./
RUN --mount=type=cache,target=/go/pkg/mod \
    --mount=type=cache,target=/root/.cache/go-build \
    go mod download

COPY . .

RUN --mount=type=cache,target=/go/pkg/mod \
    --mount=type=cache,target=/root/.cache/go-build \
    CGO_ENABLED=1 GOOS=linux go build -tags netgo,osusergo \
    -ldflags '-linkmode external -extldflags "-static"' \
    -o /app/worker ./cmd/worker/main.go

# ============================================================================
# Stage 3: Runtime — Node 22 + compiled TS worker + Go worker
# ============================================================================
FROM node:22-alpine

RUN apk add --no-cache git ca-certificates

WORKDIR /opt/worker-ts

COPY --from=ts-builder /src/worker-ts/dist ./dist
COPY --from=ts-builder /src/worker-ts/node_modules ./node_modules
COPY --from=ts-builder /src/worker-ts/package.json ./package.json
COPY proto/ir/v1/analysis.proto ./proto/ir/v1/analysis.proto
COPY --from=go-builder /app/worker /usr/local/bin/worker

RUN ln -s /opt/worker-ts/dist/index.js /opt/worker-ts/index.js

ENV CS_TYPESCRIPT_ENGINE=true

WORKDIR /app

CMD ["worker"]
