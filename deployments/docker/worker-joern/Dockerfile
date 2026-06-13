# Production Dockerfile for Code Scalpel Joern Worker.
#
# 架构：Go worker 负责 PG queue / S3 / Neo4j；pkg/analyzer/joern 作为 shim
# fork Joern frontend 生成 CPG，再调用 Step 4 cpg-to-ir.sc 输出 IR proto bytes。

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
    go build -o /app/worker ./cmd/worker/main.go

# ============================================================================
# Stage 2: Runtime — Java 21 JRE + Joern CLI + Go worker
# ============================================================================
FROM eclipse-temurin:21-jre

ARG JOERN_VERSION=v4.0.548
ARG JOERN_URL=https://github.com/joernio/joern/releases/download/${JOERN_VERSION}/joern-cli.zip

RUN apt-get update && apt-get install -y --no-install-recommends \
    bash ca-certificates curl git unzip \
    rustc cargo \
    python3 python3-pip \
    && rm -rf /var/lib/apt/lists/*

# Joern CLI 安装：优先用 buildx --build-context joern_cache=<path> 挂的本地缓存；
# 缓存不存在时 fallback 到 GitHub release 下载（1.97GB，慢）。
# 用法（推荐）：
#   docker buildx build --build-context joern_cache=agentic/tasks/202605270615-w1-joern-benchmark/joern-install/downloads \
#       -f deployments/docker/worker-joern/Dockerfile -t code-scalpel-worker-joern:latest .
RUN --mount=from=joern_cache,target=/joern-cache \
    mkdir -p /opt/joern && \
    if [ -f /joern-cache/joern-cli-v4.0.548.zip ]; then \
        echo "using cached joern zip"; \
        unzip -q /joern-cache/joern-cli-v4.0.548.zip -d /opt/joern; \
    else \
        echo "no cache; downloading from ${JOERN_URL}"; \
        curl -L "${JOERN_URL}" -o /tmp/joern-cli.zip && \
        unzip -q /tmp/joern-cli.zip -d /opt/joern && \
        rm -f /tmp/joern-cli.zip; \
    fi && \
    cd /opt/joern/joern-cli && \
    rm -f \
        abap2cpg csharpsrc2cpg ghidra2cpg gosrc2cpg javasrc2cpg jimple2cpg \
        jssrc2cpg.sh kotlin2cpg kotlinsrc2cpg php2cpg phpsrc2cpg rubysrc2cpg \
        swiftsrc2cpg.sh && \
    find . -maxdepth 1 -type f -name '*.bat' -delete && \
    rm -rf \
        frontends/abap2cpg \
        frontends/csharpsrc2cpg \
        frontends/ghidra2cpg \
        frontends/gosrc2cpg \
        frontends/javasrc2cpg \
        frontends/jimple2cpg \
        frontends/jssrc2cpg \
        frontends/kotlin2cpg \
        frontends/kotlinsrc2cpg \
        frontends/php2cpg \
        frontends/phpsrc2cpg \
        frontends/rubysrc2cpg \
        frontends/swiftsrc2cpg && \
    find lib -maxdepth 1 -type f \( \
        -name 'io.joern.abap2cpg*' -o \
        -name 'io.joern.csharpsrc2cpg*' -o \
        -name 'io.joern.ghidra2cpg*' -o \
        -name 'io.joern.gosrc2cpg*' -o \
        -name 'io.joern.javasrc2cpg*' -o \
        -name 'io.joern.jimple2cpg*' -o \
        -name 'io.joern.jssrc2cpg*' -o \
        -name 'io.joern.kotlin2cpg*' -o \
        -name 'io.joern.kotlinsrc2cpg*' -o \
        -name 'io.joern.php2cpg*' -o \
        -name 'io.joern.phpsrc2cpg*' -o \
        -name 'io.joern.rubysrc2cpg*' -o \
        -name 'io.joern.swiftsrc2cpg*' \
    \) -delete && \
    test -x rust2cpg && \
    test -x c2cpg.sh && \
    test -x pysrc2cpg && \
    test -d frontends/rust2cpg && \
    test -d frontends/c2cpg && \
    test -d frontends/pysrc2cpg && \
    test -n "$(find lib -maxdepth 1 -type f -name 'io.joern.semanticcpg-*' -print -quit)" && \
    du -sh /opt/joern/joern-cli

COPY agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir.sc /opt/cpg-to-ir.sc
COPY --from=go-builder /app/worker /usr/local/bin/worker

# Node runtime + ELK 布局 CLI（子进程调用，ADR 0023 修订 R）
COPY --from=elk-builder /usr/local/bin/node /usr/local/bin/node
COPY --from=elk-builder /src/layout-elk/dist /opt/layout-elk/dist
COPY --from=elk-builder /src/layout-elk/node_modules /opt/layout-elk/node_modules
COPY --from=elk-builder /src/layout-elk/package.json /opt/layout-elk/package.json
COPY proto/maplayout/v1/layout.proto /opt/layout-elk/proto/maplayout/v1/layout.proto
RUN ln -s /opt/layout-elk/dist/index.js /opt/layout-elk/index.js
ENV GRAPH_LAYOUT_ELK_SCRIPT=/opt/layout-elk/index.js

ENV PATH="/opt/joern/joern-cli:/opt/joern/joern-cli/bin:${PATH}"
ENV CS_JOERN_ENGINE=true
ENV CS_RUST_ENGINE=false
ENV JAVA_OPTS="-Xmx4096m"

WORKDIR /app

CMD ["worker"]
