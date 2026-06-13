# Production Dockerfile for Code Scalpel Java Worker
#
# 基于 Eclipse Temurin 21 JRE，装 jdt.ls (Eclipse JDT Language Server)，
# 加 Code Scalpel worker binary。运行时由 worker 进程直接 fork jdt.ls 子进程，
# 走 LSP / JSON-RPC 通信（pkg/analyzer/javajdt）。
#
# 历史：v1.2 W1 spike 版用于 PoC（只装 jdt.ls + Go 工具链做调试）。本次
# v1.2.1 升级为 production：加入 builder stage 编译 worker binary + 改
# entrypoint 为 worker，使 docker-compose worker-java-runtime 服务能直接
# 用此镜像跑 CS_JAVA_ENGINE=true 全语义引擎（CALLS / IMPLEMENTS / EXTENDS /
# ACCEPTS / RETURNS 等），告别 treesitter 半瘸输出（只有 CONTAINS+DEFINES）。
#
# 构建：
#   docker build -f deployments/docker/worker-java/Dockerfile -t code-scalpel-worker-java:latest .
# 或在 docker-compose up 时通过 build:context 自动构建。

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
# Stage 2: Builder — 编译 worker binary（与 Dockerfile.worker 一致）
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
# Stage 2: Runtime — Eclipse Temurin JRE + jdt.ls
# ============================================================================
FROM eclipse-temurin:21-jre

# 基础工具：worker 需要 git（克隆源码场景）、curl（健康检查）、ca-certificates
RUN apt-get update && apt-get install -y --no-install-recommends \
    git ca-certificates curl bash \
    && rm -rf /var/lib/apt/lists/*

# jdt.ls (Eclipse JDT Language Server)
# 用 snapshots/latest 拉 latest stable build，避免 hard-code 日期 bit-rot
# （W1 spike 的 1.41.0-202502261506 已 404；实际文件名 1.41.0-202410311350，
# Eclipse 偶尔会 rotate）。pkg/analyzer/javajdt/analyzer.go 默认 JdtLsHome=/opt/jdt.ls。
RUN mkdir -p /opt/jdt.ls && \
    curl -fsSL "https://download.eclipse.org/jdtls/snapshots/jdt-language-server-latest.tar.gz" \
    | tar -xz -C /opt/jdt.ls && \
    ls /opt/jdt.ls/plugins/org.eclipse.equinox.launcher_*.jar
ENV JDT_LS_HOME=/opt/jdt.ls
ENV JAVA_OPTS="-Xmx1024m"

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
