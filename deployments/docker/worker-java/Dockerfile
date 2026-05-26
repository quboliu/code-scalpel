# v1.2 W1 spike: worker-java container
# 验证 Eclipse JDT (jdt.ls) LSP 通路（不是产品镜像，spike PoC）
#
# 按 ADR-0006 §5.1 容器镜像分层（dev 版）
#
# build:   docker build -f deployments/docker/worker-java/Dockerfile -t cs-spike-java:v1.2 .
# spike run: docker run --rm -v $(pwd):/workspace -w /workspace cs-spike-java:v1.2 bash -c "ls $JDT_LS_HOME/plugins"

FROM eclipse-temurin:21-jre

# 装基础工具
RUN apt-get update && apt-get install -y --no-install-recommends \
    git ca-certificates curl bash \
    && rm -rf /var/lib/apt/lists/*

# 装 jdt.ls（Eclipse JDT Language Server）
ARG JDT_LS_VERSION=1.40.0
ARG JDT_LS_DATE=202410311900
RUN mkdir -p /opt/jdt.ls && \
    curl -fsSL "https://download.eclipse.org/jdtls/milestones/${JDT_LS_VERSION}/jdt-language-server-${JDT_LS_VERSION}-${JDT_LS_DATE}.tar.gz" \
    | tar -xz -C /opt/jdt.ls
ENV JDT_LS_HOME=/opt/jdt.ls
ENV JAVA_OPTS="-Xmx768m"

# 装 Go (用于跑 spike 客户端代码)
ARG GO_VERSION=1.24.1
RUN curl -fsSL https://go.dev/dl/go${GO_VERSION}.linux-arm64.tar.gz | tar -xz -C /usr/local
ENV PATH="/usr/local/go/bin:${PATH}"
ENV GOCACHE=/tmp/go-build-cache

WORKDIR /workspace

CMD ["bash", "-c", "echo 'spike container ready; run: go run ./pkg/analyzer/spike/lsp_smoke.go java'"]
