# Production Dockerfile for Code Scalpel Rust Worker
#
# 基于 rust:1.93-slim-bookworm，装 rust-analyzer 二进制，加 Code Scalpel worker
# binary。运行时由 worker 进程直接 fork rust-analyzer 子进程，走 LSP / JSON-RPC
# 通信（pkg/analyzer/rustanalyzer）。
#
# 历史：v1.2 W1 spike 版用于 PoC。本次 v1.2.1 升级为 production：加 builder
# stage 编译 worker binary + entrypoint 改 worker，让 docker-compose
# worker-rust-runtime 直接用此镜像跑 CS_RUST_ENGINE=true 全语义引擎（CALLS /
# IMPLEMENTS / FIELD_OF_TYPE / IMPORTS / EMBEDS 等 Rust trait + impl 关系），
# 告别 treesitter 0 边输出。
#
# 构建：
#   docker build -f deployments/docker/worker-rust/Dockerfile -t code-scalpel-worker-rust:latest .

# ============================================================================
# Stage 1: ELK 布局 CLI builder（Node）
# ============================================================================
FROM node:22-bookworm-slim AS elk-builder

WORKDIR /src/layout-elk

COPY deployments/docker/layout-elk/package*.json ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci

COPY deployments/docker/layout-elk ./
RUN npm run build && npm prune --omit=dev

# ============================================================================
# Stage 2: Builder — 编译 worker binary
# ============================================================================
FROM golang:1.25.11-bookworm AS builder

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
    go build -o /app/worker ./cmd/worker/main.go

# ============================================================================
# Stage 2: Runtime — rust toolchain + rust-analyzer
# ============================================================================
FROM rust:1.93-slim-bookworm

# 基础工具
RUN apt-get update && apt-get install -y --no-install-recommends \
    git ca-certificates curl pkg-config \
    && rm -rf /var/lib/apt/lists/*

# rust-analyzer（rustup component，自动按当前架构选 binary）
RUN rustup component add rust-analyzer && \
    rust-analyzer --version

# 让 rust-analyzer 可执行文件落到 PATH 中常规位置（pkg/analyzer/rustanalyzer/
# analyzer.go 默认 RaCmd="rust-analyzer"，依赖 PATH）。rustup 安装路径已自动加入
# PATH，无需额外配置。
ENV RUST_ANALYZER_MAX_MEMORY=2048

# worker binary
COPY --from=builder /app/worker /usr/local/bin/worker

# Node runtime + ELK 布局 CLI（子进程调用，ADR 0023 修订 R）
COPY --from=elk-builder /usr/local/bin/node /usr/local/bin/node
COPY --from=elk-builder /src/layout-elk/dist /opt/layout-elk/dist
COPY --from=elk-builder /src/layout-elk/node_modules /opt/layout-elk/node_modules
COPY --from=elk-builder /src/layout-elk/package.json /opt/layout-elk/package.json
COPY proto/maplayout/v1/layout.proto /opt/layout-elk/proto/maplayout/v1/layout.proto
RUN ln -s /opt/layout-elk/dist/index.js /opt/layout-elk/index.js
ENV GRAPH_LAYOUT_ELK_SCRIPT=/opt/layout-elk/index.js

WORKDIR /app

CMD ["worker"]
