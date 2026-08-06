# TODO-022 后端现状

## 现状

- `pkg/api/router.go` 已有全局 middleware：Recovery、Logger、Tracing、Metrics、CORS。
- 认证、限流和各业务 handler 返回错误时多使用 `c.JSON(status, ErrorResponse{Error, Details})` 或 `AbortWithStatusJSON`。
- 不同领域各自定义 `ErrorResponse`，字段基本是 `error/details`，没有 request id、trace id、code。
- `pkg/observability/tracing` 已提供 `SpanIDs(ctx)`，但 HTTP 响应未暴露 trace id。

## 约束

- SSE 和大文件成功响应不能被全局 middleware 缓冲。
- 只在 4xx/5xx 时捕获并包装响应体；2xx/3xx 直接 passthrough。
- 非 JSON error 也应 fail-closed 包装成 JSON envelope。
