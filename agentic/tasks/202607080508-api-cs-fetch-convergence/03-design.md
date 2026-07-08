# TODO-021 设计

## API 通道

1. `fetchApi`：认证 JSON 默认通道，内部走 `/api/cs`。
2. `fetchApiBlob`：认证下载通道，内部走 `/api/cs`，依赖 BFF 原样转发 body/header。
3. `fetchCsRaw` / `fetchCsResponse`：认证非 JSON 通道，用于 FormData、text/plain、自定义状态处理。
4. `fetchCsEventStream`：认证 SSE 通道，用 `/api/cs` 同源请求，浏览器只发送 HttpOnly cookie。
5. `fetchPublicApi`：匿名公开 JSON 通道，显式 direct 到 `/api/v1`，不注入 Bearer。

## BFF 转发

- `/api/cs` 对上游 response 采用 raw body passthrough，不再默认 `text()` 缓冲。
- 请求 body 用 `arrayBuffer()` 读取后原样转发，保留传入 `Content-Type`。
- 转发 `Accept`，让 SSE GET/POST 可以穿过 BFF。
- 响应 header 只复制安全且业务需要的 header：`content-type`、`content-disposition`、`cache-control`、`etag`、`last-modified`。

## 迁移策略

- 共享 `fetchApi` 一次切换，覆盖大多数 domain API。
- 公开 Cody 使用 `fetchPublicApi`，避免被登录态代理拦截。
- SSE 调用统一切到 `fetchCsEventStream`。
- 组件级直连改为 `fetchCsRaw` 或 `/api/cs` resource URL，不再读 `localStorage.token`。

## 回滚

- 若 `/api/cs` BFF 出现系统性问题，可短期把 `fetchApi` 改回 direct `fetchRaw`，但不得恢复默认 localStorage bearer。
