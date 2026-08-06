# syntax=docker/dockerfile:1.7
# Production Dockerfile for Code Scalpel Joern Worker.
#
# 架构：Go worker 负责 PG queue / S3 / Neo4j；pkg/analyzer/joern 作为 shim
# fork Joern frontend 生成 CPG，再调用 Step 4 cpg-to-ir.sc 输出 IR proto bytes。

# ============================================================================
# Stage 1: 力导向布局 CLI builder（Node，ADR 0023 修订三）
# ============================================================================
FROM node:22-bookworm-slim AS forcemap-builder

WORKDIR /src/layout-forcemap

COPY deployments/docker/layout-forcemap/package*.json ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --omit=dev

COPY deployments/docker/layout-forcemap ./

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
    go build -o /app/worker ./cmd/worker/main.go && \
    go build -o /app/analyze-runner ./cmd/analyze-runner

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

# Joern CLI 安装：
# 1. 优先使用 compose additional_contexts 挂进来的本地 joern-cache。
# 2. 如果本地没有预下载 zip，再从 GitHub release 下载（约 2GB）。
# 3. 下载文件放在固定 BuildKit cache id 中，后续重建可复用，网络中断后可重试/续传。
RUN --mount=type=cache,id=code-scalpel-joern-cli-v4.0.548,target=/joern-cache,sharing=locked \
    --mount=type=bind,from=joern-cache,source=.,target=/joern-local,readonly \
    set -eux; \
    mkdir -p /opt/joern /joern-cache; \
    JOERN_ZIP="/joern-cache/joern-cli-${JOERN_VERSION}.zip"; \
    JOERN_PART="${JOERN_ZIP}.part"; \
    LOCAL_JOERN_ZIP="/joern-local/joern-cli-${JOERN_VERSION}.zip"; \
    if [ ! -s "${JOERN_ZIP}" ] && [ -s "${LOCAL_JOERN_ZIP}" ]; then \
        echo "using local Joern CLI ${LOCAL_JOERN_ZIP}"; \
        cp "${LOCAL_JOERN_ZIP}" "${JOERN_ZIP}"; \
    fi; \
    if [ ! -s "${JOERN_ZIP}" ]; then \
        echo "downloading ${JOERN_URL}"; \
        attempt=1; \
        while [ "${attempt}" -le 5 ]; do \
            if curl -fL \
                --retry 20 \
                --retry-all-errors \
                --retry-delay 5 \
                --connect-timeout 30 \
                --speed-time 60 \
                --speed-limit 10240 \
                -C - "${JOERN_URL}" \
                -o "${JOERN_PART}"; then \
                mv "${JOERN_PART}" "${JOERN_ZIP}"; \
                break; \
            fi; \
            echo "Joern download attempt ${attempt} failed; retrying"; \
            attempt=$((attempt + 1)); \
            sleep 10; \
        done; \
    fi; \
    test -s "${JOERN_ZIP}"; \
    unzip -q "${JOERN_ZIP}" -d /opt/joern; \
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
COPY --from=go-builder /app/analyze-runner /usr/local/bin/analyze-runner
COPY --from=go-builder /app/analyze-runner /app/analyze-runner
ENV ANALYZE_RUNNER_PATH=/app/analyze-runner

# Node runtime + 力导向布局 CLI（子进程调用，ADR 0023 修订 R）
COPY --from=forcemap-builder /usr/local/bin/node /usr/local/bin/node
COPY --from=forcemap-builder /src/layout-forcemap/node_modules /opt/layout-forcemap/node_modules
COPY --from=forcemap-builder /src/layout-forcemap/package.json /opt/layout-forcemap/package.json
COPY --from=forcemap-builder /src/layout-forcemap/index.js /opt/layout-forcemap/index.js
ENV GRAPH_LAYOUT_FORCEMAP_SCRIPT=/opt/layout-forcemap/index.js

ENV PATH="/opt/joern/joern-cli:/opt/joern/joern-cli/bin:${PATH}"
ENV CS_JOERN_ENGINE=true
ENV CS_RUST_ENGINE=false
ENV JAVA_OPTS="-Xmx4096m"

WORKDIR /app

CMD ["worker"]
