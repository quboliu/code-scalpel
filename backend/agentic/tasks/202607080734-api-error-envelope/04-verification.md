# TODO-022 后端验证

## 自动化验证

- `go test ./pkg/api/middleware`：通过，覆盖 request id、legacy error body、默认 code、文本错误、成功 passthrough。
- `go test ./pkg/api/...`：通过，确认全 API 子树在全局 middleware 调整后仍稳定。
- `docker compose -f deployments/docker-compose.yml build server`：通过，后端镜像可构建。

## 部署验证

- `docker compose -f deployments/docker-compose.yml up -d --no-deps --force-recreate server`：只重建 `server`，不动依赖服务。
- `docker inspect --format='{{.State.Health.Status}}' codescalpel-server`：轮询后 `healthy`。
- `curl -sS -i -H 'X-Request-Id: req-live-12345678' http://127.0.0.1:8080/api/v1/projects`：真实部署 endpoint 返回 401 envelope：
  - header: `X-Request-Id: req-live-12345678`
  - header: `X-Trace-Id: req-live-12345678`
  - body code: `unauthorized`
  - body message: `Authorization header is required`
