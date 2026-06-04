# 01 需求分析

## 文档信息

- Task ID: 202606040955-diagram-thumbnail-preview-fix
- 需求标题: owner/ai_generated 图预渲染缩略图可鉴权 serve
- 日期: 2026-06-04
- 负责人: Codex

## 1. 需求背景

My Diagrams 列表中，`diagram_sets` DTO 已提供 `/diagrams/<id>/thumbnail?v=<ts>` 缩略图代理 URL，后端可从对象存储 stream 预渲染 SVG。当前代理路由注册在强制鉴权 group 之外，handler 固定以 `uuid.Nil` 调用 `ThumbnailRef`，导致 `ThumbnailRef` 只允许 `source_kind=builtin`。owner / ai_generated 图即使已有 ready 缩略图，也只能前端客户端渲染，144 张图列表会产生额外渲染开销。

## 2. 目标与非目标

### 2.1 目标

- 登录用户访问自己 owner / ai_generated 图卡片时，可使用预渲染 SVG 缩略图。
- 无 token 的公共访问仍保持 builtin-only 行为，公共图库普通 `<img>` 不需要 Bearer。
- owner 缩略图必须继续走 `ThumbnailRef(userID, id)` 的可见范围控制，避免跨用户读取 draft 缩略图。
- 前端 owner / ai_generated 图通过 authed fetch 取 blob object URL，再交给 `<img>` 显示，并保留 GraphRenderer 兜底。

### 2.2 非目标

- 不改 `ThumbnailRef` 的可见性规则。
- 不改 GraphRenderer 本身或 fit contain 行为。
- 不引入签名 URL、缓存 schema、数据库结构或对象存储路径变更。
- 不碰 docker / compose / live stack。

## 3. 用户故事

1. 作为已登录用户，我希望 My Diagrams 中自己的图优先显示预渲染缩略图，以便大列表滚动更快。
2. 作为公共图库访问者，我希望 builtin 图继续无需登录即可显示缩略图，以便现有公开体验不退化。
3. 作为拥有私有图的用户，我希望其他用户不能通过缩略图 URL 读取我的 draft 预览，以便权限边界保持一致。
4. 作为前端使用者，我希望缩略图加载失败时仍能看到客户端渲染兜底，以便对象存储缺图或网络失败不造成破图。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 图卡片进入视口，浏览器发起缩略图请求。
- 系统输入: `Authorization: Bearer <token>`、diagram id、DTO 中的 thumbnail URL、`source_kind`。
- 依赖输入: JWT secret、`diagram_sets.thumbnail_status`、对象存储中的 SVG。

### 4.2 输出

- 页面/接口输出: `GET /diagrams/:id/thumbnail` 对 owner 可见图返回 SVG，对不可见图返回 404。
- 数据输出: 无 schema 或持久化数据变更。
- 日志/指标输出: 无新增日志或指标。

## 5. 影响范围

### 5.1 涉及模块

- `pkg/api/middleware`: 增加可选鉴权中间件。
- `pkg/api/diagramset`: 缩略图路由和 handler 使用真实 userID。
- `web/app/src/app/(dashboard)/workbench/draw/components/library/DiagramCard.tsx`: owner / ai_generated 缩略图 blob 加载。
- `web/app/src/lib/api.ts`: 最小导出既有 `fetchApiBlob` helper，复用 Bearer 注入。

### 5.2 涉及接口

- `GET /api/v1/diagrams/:id/thumbnail`: 支持可选 Bearer。无 token 行为不变；有合法 token 时按登录用户可见范围查找 thumbnail。

### 5.3 涉及配置

- 无新增配置；复用现有 JWT 配置。

### 5.4 涉及数据/存储

- 无数据结构变更；继续读取既有 `diagram_sets.thumbnail` 和对象存储 SVG。

### 5.5 涉及部署/运维

- 无部署脚本或生产配置变更。

## 6. 约束条件

- 技术约束: 只做加法式修复；`ThumbnailRef` 逻辑保持不动；GraphRenderer 不改。
- 兼容性约束: builtin/public `<img>` 行为不变。
- 安全/权限约束: owner 访问必须由 JWT 解析出的 userID 进入 `applyVisibleScope`。
- 验证约束: 仅运行 `go build ./...`、`go vet ./...`、`go test ./pkg/api/diagramset/...`、`cd web && npx tsc --noEmit`。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 可选鉴权误把无 token 请求拒绝 | 公共图库 builtin 缩略图退化 | 中 | 无 token 直接 `Next()`，userID 保持 Nil |
| 可选鉴权误放行无效 token | 权限语义不清，可能掩盖登录态错误 | 中 | 有 Bearer 但解析失败时返回 401；无 Bearer 才放行 |
| 前端 blob URL 泄漏 | 大列表滚动造成内存增长 | 中 | thumbnail/source_kind 变化和组件卸载时 revoke object URL |
| owner 缩略图 fetch 失败 | 图卡片破图 | 中 | fetch 失败置 `thumbFailed`，走既有 GraphRenderer fit 兜底 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | 有合法 token 的 owner/ai_generated ready 缩略图可被 serve | handler 调用 `ThumbnailRef(userID, id)`；服务测试覆盖 owner 可取 | US-1 |
| AC-2 | 无 token 仍只允许 builtin | `ThumbnailRef(uuid.Nil, ownerID)` 返回 ErrNotFound；builtin 可取 | US-2 |
| AC-3 | 跨用户不能取 owner draft 缩略图 | `ThumbnailRef(otherUser, ownerDiagram)` 返回 ErrNotFound | US-3 |
| AC-4 | 前端 owner/ai 使用 authed blob `<img>` 且失败兜底 | 非 builtin 分支使用 `fetchApiBlob`，失败后 GraphRenderer fit 分支可用 | US-1, US-4 |
| AC-5 | 规定验证命令通过或明确记录阻塞 | 4 条验证命令结果写入 `04-verification.md` | 全部 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: `fetchApiBlob` 当前未导出，需做最小导出以复用 Bearer 注入 helper。
- 是否存在阻塞: 无。
