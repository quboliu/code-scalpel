# TODO-022 前端现状

## 现状

- `ApiError` 只有 `status/message/body`。
- `apiErrorFromResponse` 只识别 `error/message` 文本。
- `auth.ts`、agent stream、graph stream 内有局部错误解析。
- `/api/cs` BFF 只透传少量 header，不透传 request/trace id。

## 风险

- 若只改后端 envelope，前端仍然无法按稳定 `code` 处理。
- 若 BFF 不透传 request header，用户侧只能看到 body 内 id，浏览器 Network 不方便关联。
