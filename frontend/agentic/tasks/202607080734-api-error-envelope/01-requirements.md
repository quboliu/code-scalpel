# TODO-022 需求：前端读取统一 API error envelope

## 背景

TODO-021 后，核心业务请求已经通过 `/api/cs` BFF。TODO-022 后端会把核心 API 错误统一为 `{request_id, trace_id, code, message, details}`。前端 `ApiError` 需要把这些字段变成稳定属性，供 toast、表单、日志和会话处理使用。

## 目标

- `ApiError` 暴露 `code`、`requestId`、`traceId`、`details`。
- 兼容 legacy `{error, message, details}`。
- `/api/cs` BFF 透传 `X-Request-Id`、`X-Trace-Id`。
- BFF 自身 401/502 也返回同形状 envelope。

## 非目标

- 不重写所有 toast 文案。
- 不改变现有 `err.status` 分支语义。
