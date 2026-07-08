# TODO-022 前端设计

## Module

`src/lib/api/_client.ts` 的 `ApiError` 是前端错误合同 Module。

## Interface

```ts
new ApiError(status, message, body, {
  code,
  requestId,
  traceId,
  details,
})
```

旧调用仍可只传前三个参数。

## 实现

- `parseApiErrorBody` 识别后端新 envelope。
- legacy body fallback：
  - message = `error || message || fallback`
  - code = status 默认映射
  - details = body.details
- BFF 自身错误用同形状 envelope，`trace_id` 先等于 `request_id`。
- `/api/cs` 和 auth BFF 都透传 `X-Request-Id` / `X-Trace-Id`；无上游 trace 时用 BFF 生成的 request id 兜底。
