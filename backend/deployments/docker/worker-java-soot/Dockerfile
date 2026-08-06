# Production Dockerfile for Code Scalpel Java SootUp Worker.
#
# 架构：Go worker 仍负责 PG queue / S3 / Neo4j；Java fat jar 只由
# pkg/analyzer/javasoot 作为 subprocess 调用，stdout 输出 IR proto bytes。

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
# Stage 2: Java builder — 编译 SootUp fat jar
# ============================================================================
FROM maven:3.9-eclipse-temurin-21 AS java-builder

WORKDIR /src

COPY agentic/tasks/202605270615-w1-sootup-poc/sootup-poc ./sootup-poc

WORKDIR /src/sootup-poc

RUN --mount=type=cache,target=/root/.m2 \
    mvn -DskipTests package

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
# Stage 3: Runtime — Java 21 JDK + SootUp fat jar + Go worker
# ============================================================================
# 必须用 JDK（含 javax.tools.JavaCompiler），不能用 JRE：SootUp v2 的
# OTFCompileAnalysisInputLocation 需要 javac 把 source archive (.zip 含 .java)
# 即时编译成 .class 才能跑分析。JRE 缺 compiler 会触发
# NullPointerException: Cannot invoke "javax.tools.JavaCompiler.getStandardFileManager"
# because "compiler" is null。
FROM eclipse-temurin:21-jdk

RUN apt-get update && apt-get install -y --no-install-recommends \
    git ca-certificates bash \
    && rm -rf /var/lib/apt/lists/*

COPY --from=java-builder /src/sootup-poc/target/sootup-worker.jar /opt/sootup-worker.jar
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

ENV CS_JAVA_ENGINE_SOOT=true
ENV CS_JAVA_ENGINE=false
ENV JAVA_OPTS="-Xmx4096m"

WORKDIR /app

CMD ["worker"]
