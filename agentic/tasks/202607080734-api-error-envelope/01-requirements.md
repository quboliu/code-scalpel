# TODO-022 需求：统一 API error envelope 和 request_id/trace_id

## 背景

当前后端 handler 大量直接返回 `{error, details}` 或 `gin.H{"error": ...}`。前端只能按 message 文本处理错误，无法稳定识别 401/403/404/409/500，也无法把用户报错与后端日志、trace 对齐。

## 目标

- 所有核心 API 4xx/5xx JSON 响应统一为 `{request_id, trace_id, code, message, details}`。
- 每个请求都有 `X-Request-Id` 响应头；若上游传入合法 request id 则沿用，否则生成。
- 错误 code 至少覆盖 401/403/404/409/500 的稳定默认值。
- 不逐个重写 handler；在全局 middleware seam 统一包装 legacy 错误。

## 非目标

- 不在本任务迁移 OpenAPI 全量错误 schema。
- 不改变成功响应格式。
- 不改变业务错误判定，只规范输出合同。
