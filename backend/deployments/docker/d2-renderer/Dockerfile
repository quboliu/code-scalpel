# Stage 1: Build Go binary
FROM golang:1.25.11-alpine AS builder
WORKDIR /app
COPY main.go .
RUN go mod init d2-renderer && CGO_ENABLED=0 go build -o d2-renderer .

# Stage 2: Download d2 binary
FROM golang:1.25.11-alpine AS d2dl
RUN apk add --no-cache wget tar \
    && ARCH="$(uname -m | sed 's/aarch64/arm64/;s/x86_64/amd64/')" \
    && D2_VERSION="v0.7.0" \
    && wget -q "https://github.com/terrastruct/d2/releases/download/${D2_VERSION}/d2-${D2_VERSION}-linux-${ARCH}.tar.gz" -O /tmp/d2.tar.gz \
    && mkdir -p /tmp/d2-extract \
    && tar -xzf /tmp/d2.tar.gz -C /tmp/d2-extract --strip-components=1 \
    && cp /tmp/d2-extract/bin/d2 /usr/local/bin/d2 \
    && chmod +x /usr/local/bin/d2

# Stage 3: Runtime
FROM golang:1.25.11-alpine
RUN apk add --no-cache ca-certificates
COPY --from=builder /app/d2-renderer /usr/local/bin/d2-renderer
COPY --from=d2dl /usr/local/bin/d2 /usr/local/bin/d2
EXPOSE 3002
CMD ["d2-renderer"]
