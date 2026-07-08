# TODO-022 后端设计

## Module

`pkg/api/middleware` 增加两个 Module：

- `RequestID`：为每个请求生成/透传 request id，并写入 Gin context 和 `X-Request-Id`。
- `ErrorEnvelope`：在 handler seam 外捕获 4xx/5xx 响应，统一包装为 `ErrorEnvelopeResponse`。

## Interface

错误响应固定为：

```json
{
  "request_id": "...",
  "trace_id": "...",
  "code": "not_found",
  "message": "Project not found",
  "details": "optional structured or text detail"
}
```

## Code 映射

- 400: `bad_request`
- 401: `unauthorized`
- 403: `forbidden`
- 404: `not_found`
- 409: `conflict`
- 413: `payload_too_large`
- 429: `rate_limited`
- 500: `internal_error`
- 502: `bad_gateway`
- 503: `service_unavailable`

若 legacy body 已含 `code`，且为安全 snake_case，则保留。

## 实现策略

- response writer 对 status `<400` 直接 passthrough。
- status `>=400` 时先 capture body，handler 结束后统一写 envelope。
- `trace_id` 优先取 OTel span；无有效 span 时 fallback 为 `request_id`，保证字段非空。
- middleware 顺序必须是 `RequestID -> ErrorEnvelope -> Recovery -> Logger/Tracing/Metrics/CORS`。这样普通 handler 错误和 `gin.Recovery()` 生成的 panic 500 都能被同一个 envelope seam 包住。
