# Production Dockerfile for Code Scalpel Java SootUp Worker.
#
# 架构：Go worker 仍负责 PG queue / S3 / Neo4j；Java fat jar 只由
# pkg/analyzer/javasoot 作为 subprocess 调用，stdout 输出 IR proto bytes。

# ============================================================================
# Stage 1: Java builder — 编译 SootUp fat jar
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

ENV CS_JAVA_ENGINE_SOOT=true
ENV CS_JAVA_ENGINE=false
ENV JAVA_OPTS="-Xmx4096m"

WORKDIR /app

CMD ["worker"]
