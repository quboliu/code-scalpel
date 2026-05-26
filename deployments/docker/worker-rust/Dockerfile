# v1.2 W1 spike: worker-rust container
# 验证 rust-analyzer LSP 通路（不是产品镜像，spike PoC）
#
# 按 ADR-0007 §5.1 容器镜像分层（dev 版）
#
# build:   docker build -f deployments/docker/worker-rust/Dockerfile -t cs-spike-rust:v1.2 .
# spike run: docker run --rm -v $(pwd):/workspace -w /workspace cs-spike-rust:v1.2 bash -c "rust-analyzer --version"

FROM rust:1.93-slim-bookworm

# 装 rust-analyzer + 编译工具
RUN apt-get update && apt-get install -y --no-install-recommends \
    git ca-certificates curl pkg-config \
    && rm -rf /var/lib/apt/lists/*

# rust-analyzer (rustup component)
RUN rustup component add rust-analyzer

# 装 Go (用于跑 spike 客户端代码)
ARG GO_VERSION=1.24.1
RUN curl -fsSL https://go.dev/dl/go${GO_VERSION}.linux-arm64.tar.gz | tar -xz -C /usr/local
ENV PATH="/usr/local/go/bin:/root/.cargo/bin:${PATH}"
ENV GOCACHE=/tmp/go-build-cache
ENV RUST_ANALYZER_MAX_MEMORY=1024

WORKDIR /workspace

# spike 默认入口：run go test in spike package（W1 验通路）
CMD ["bash", "-c", "echo 'spike container ready; run: go run ./pkg/analyzer/spike/lsp_smoke.go'"]
