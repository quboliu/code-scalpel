# MinIO removed its public container images. Build the pinned official release.
FROM golang:1.25.11-bookworm AS builder
ARG MINIO_VERSION=RELEASE.2025-10-15T17-29-55Z
ARG MC_VERSION=RELEASE.2025-08-13T08-35-41Z
ARG TARGETARCH
ENV GOMAXPROCS=2 GOMEMLIMIT=2GiB
RUN git clone --depth 1 --branch "${MINIO_VERSION}" https://github.com/minio/minio.git /src/minio
WORKDIR /src/minio
RUN --mount=type=cache,target=/go/pkg/mod \
    --mount=type=cache,target=/root/.cache/go-build \
    CGO_ENABLED=0 go build -p 2 -trimpath -ldflags="-s -w" -o /out/minio .
WORKDIR /out
RUN set -eu; \
    artifact="mc.linux-${TARGETARCH}.${MC_VERSION}"; \
    release="https://github.com/minio/mc/releases/download/${MC_VERSION}"; \
    curl -fL --retry 5 "${release}/${artifact}" -o "${artifact}"; \
    curl -fL --retry 5 "${release}/${artifact}.sha256sum" -o "${artifact}.sha256sum"; \
    awk -v file="${artifact}" '{print $1 "  " file}' "${artifact}.sha256sum" | sha256sum -c -; \
    mv "${artifact}" mc; chmod +x mc
FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl && rm -rf /var/lib/apt/lists/*
COPY --from=builder /out/minio /usr/local/bin/minio
COPY --from=builder /out/mc /usr/local/bin/mc
EXPOSE 9000 9001
ENTRYPOINT ["minio"]
CMD ["server", "/data", "--console-address", ":9001"]
