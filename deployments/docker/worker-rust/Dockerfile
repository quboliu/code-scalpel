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
# Stage 1: Builder — 编译 worker binary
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

WORKDIR /app

CMD ["worker"]
