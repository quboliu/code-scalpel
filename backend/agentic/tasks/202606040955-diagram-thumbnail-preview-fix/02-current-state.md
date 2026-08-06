# 02 现状分析

## 文档信息

- Task ID: 202606040955-diagram-thumbnail-preview-fix
- 需求标题: owner/ai_generated 图预渲染缩略图可鉴权 serve
- 日期: 2026-06-04
- 负责人: Codex

## 1. 当前实现位置

- 后端缩略图路由在 `pkg/api/diagramset/handler.go` 的 `RegisterRoutes` 中注册为 `rg.GET("/diagrams/:id/thumbnail", h.Thumbnail)`，位于强制鉴权 group 外。
- `Thumbnail` handler 解析 id 后固定调用 `h.service.ThumbnailRef(uuid.Nil, id)`。
- `pkg/api/diagramset/service.go` 的 `ThumbnailRef(userID, id)` 在 `userID == uuid.Nil` 时强制 `source_kind=builtin`；否则调用 `applyVisibleScope`。
- `pkg/api/middleware/auth.go` 只有强制 `Auth` 中间件，缺少可选鉴权变体。
- `DiagramCard.tsx` 当前按 `source_kind` gate：仅 builtin 走普通 `<img>`；owner / ai_generated 直接 GraphRenderer fit 兜底。
- `web/app/src/lib/api.ts` 已有 `fetchRaw` / `fetchApiBlob` 自动注入 Bearer，但 `fetchApiBlob` 目前未导出。

## 2. 关键路径

1. 列表 DTO 返回 `thumbnail="/diagrams/<id>/thumbnail?v=<ts>"`。
2. builtin 图前端拼接 API base 后使用 `<img src>` 请求，无 Bearer。
3. owner / ai_generated 图因为 `<img>` 无法携带 Bearer，当前被前端直接排除出 `<img>` 快路。
4. 后端 thumbnail route 即使收到 Bearer，当前 handler 也不会读取，始终 builtin-only。

## 3. 调用链

- 前端 owner 缩略图新链路: `DiagramCard` → `fetchApiBlob(thumbnail)` → `fetchRaw` 注入 `Authorization` → `GET /diagrams/:id/thumbnail`。
- 后端新链路: optional auth middleware 解析 Bearer → `middleware.GetUserID(c)` → `ThumbnailRef(userID, id)` → `applyVisibleScope` → object store stream。
- public builtin 链路: 普通 `<img>` → optional auth 未见 Bearer 放行 → userID Nil → `ThumbnailRef(uuid.Nil, id)` builtin-only。

## 4. 已知问题

- handler 硬编码 Nil 是 owner 缩略图 404 的直接原因。
- 前端若只把 owner 改回 `<img>`，仍不能带 Bearer，会恢复 404 和破图风险。
- `fetchApiBlob` 未导出造成复用 Bearer helper 需要一个最小 API helper 导出。

## 5. 影响上下游

- 上游: JWT 配置与 Authorization header 解析。
- 下游: `ThumbnailRef` 可见性查询、对象存储下载、浏览器缓存和 blob object URL 生命周期。
- 不影响: diagram 创建、thumbnail runner、GraphRenderer、数据库 schema、公共图库普通 `<img>`。

## 6. 现状结论

根因和用户给出的事实一致：serve 层无法拿到真实 userID，前端也无法通过原生 `<img>` 带 token。需要同时补后端 optional auth 和前端 authed blob 加载，才能让 owner/ai_generated 的预渲染缩略图真实可用。
