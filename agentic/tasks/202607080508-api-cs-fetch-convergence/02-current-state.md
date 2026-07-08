# TODO-021 现状复核

## 已有能力

- `/api/auth/login` 登录后写入 HttpOnly `cs_token`。
- `/api/cs/*` 会读取 session cookie，并把 JWT 作为 Bearer 转发给后端。
- `auth.me` 与 `projects` 已先行迁移到 `/api/cs`。
- `CS_ALLOW_REQUEST_BEARER` 默认为关闭，request Authorization 只作为显式 legacy 窗口。

## 主要问题

- `fetchApi` 仍基于 direct `fetchRaw`，默认访问 `/api/v1`。
- `/api/cs` 代理当前按文本 body 读取，并默认补 `Content-Type: application/json`，无法安全承载 FormData、text/plain、blob 下载和通用流式响应。
- `space.upload` 使用 FormData，但走 direct `fetchRaw`。
- `artifacts.download/report.download` 使用 `fetchApiBlob`，迁移前需要 BFF 保留 binary body 和 `Content-Disposition`。
- `agent.stream`、`graph.explainStream`、`cody.stream`、draw agent chat 是 SSE，需要独立按流式响应处理。
- 多个组件仍手工读取 `localStorage.token`：draw hooks、graph renderer、geojson、cards 数据源、file-browser、space collab token、diagram thumbnails。

## 风险

- 只把 URL 改成 `/api/cs` 而不升级 BFF，会让下载被 `text()` 破坏、FormData content-type 丢 boundary、SSE 被缓冲。
- 匿名公开接口误走 `/api/cs` 会从无需登录变成 401。
- 图片/缩略图若仍走后端直连 URL，`<img>` 或 blob fetch 不会自动携带 HttpOnly session 到后端域。
