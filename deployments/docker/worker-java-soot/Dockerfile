# Production Dockerfile for Code Scalpel Java SootUp Worker.
#
# 架构：Go worker 仍负责 PG queue / S3 / Neo4j；Java fat jar 只由
# pkg/analyzer/javasoot 作为 subprocess 调用，stdout 输出 IR proto bytes。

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
    go build -o /app/worker ./cmd/worker/main.go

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

# Node runtime + ELK 布局 CLI（子进程调用，ADR 0023 修订 R）
COPY --from=elk-builder /usr/local/bin/node /usr/local/bin/node
COPY --from=elk-builder /src/layout-elk/dist /opt/layout-elk/dist
COPY --from=elk-builder /src/layout-elk/node_modules /opt/layout-elk/node_modules
COPY --from=elk-builder /src/layout-elk/package.json /opt/layout-elk/package.json
COPY proto/maplayout/v1/layout.proto /opt/layout-elk/proto/maplayout/v1/layout.proto
RUN ln -s /opt/layout-elk/dist/index.js /opt/layout-elk/index.js
ENV GRAPH_LAYOUT_ELK_SCRIPT=/opt/layout-elk/index.js

ENV CS_JAVA_ENGINE_SOOT=true
ENV CS_JAVA_ENGINE=false
ENV JAVA_OPTS="-Xmx4096m"

WORKDIR /app

CMD ["worker"]
