# 03 方案设计

## 文档信息

- Task ID: 202606040955-diagram-thumbnail-preview-fix
- 需求标题: owner/ai_generated 图预渲染缩略图可鉴权 serve
- 日期: 2026-06-04
- 负责人: Codex

## 1. 设计目标

- 保持 public builtin 行为不变。
- 对带合法 Bearer 的 thumbnail 请求解析 userID，并复用 `ThumbnailRef` 现有权限规则。
- 前端非 builtin 图通过 authed fetch 取 blob object URL，再用 `<img>` 显示。
- 失败时保持 GraphRenderer fit 和 IntersectionObserver 懒加载兜底。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | thumbnail route 加 optional auth；前端 owner/ai 用 authed fetch blob | 复用现有权限模型；public 兼容；改动小 | 需要管理 blob URL 生命周期 | 是 |
| B | 生成签名 URL 直连对象存储 | 浏览器缓存友好，后端压力小 | 涉及签名、过期、对象存储策略，超出本次边界 | 否 |
| C | 继续只客户端渲染 owner/ai | 无后端改动 | 不能达成性能目标 | 否 |

## 3. 最终方案

### 3.1 方案说明

- 在 `middleware` 增加 `OptionalAuth`。无 Authorization header 时直接放行；有 Bearer 时按 `Auth` 同一解析逻辑验证 JWT，成功后写入 `ContextKeyUserID` / `ContextKeyEmail`，失败返回 401。
- `diagramset.RegisterRoutes` 接收 optional auth middleware，并只挂到 `/diagrams/:id/thumbnail` 路由。
- `Thumbnail` 从 gin context 读取 userID；不存在则使用 `uuid.Nil`；调用 `ThumbnailRef(userID, id)`。
- thumbnail 响应缓存按访问身份区分：匿名 builtin 保持 `public, max-age=604800`；带 userID 的响应改为 `private, max-age=604800`，避免共享缓存保存 owner SVG。
- 前端 `DiagramCard` 保持 builtin 普通 `<img>` 路径。非 builtin 且有 thumbnail 时，等卡片被 IntersectionObserver 预热后调用 `fetchApiBlob`，创建 `URL.createObjectURL(blob)`，渲染 `<img src={objectURL}>`。
- object URL 在 thumbnail/source_kind 变化、fetch 被清理或组件卸载时释放。
- fetch 失败或 `<img>` onError 时置 `thumbFailed`，继续走既有 GraphRenderer fit 兜底。

### 3.2 选择理由

- 权限安全集中在 `ThumbnailRef` 和 `applyVisibleScope`，不新增绕过路径。
- builtin public 路径仍无 token、无 blob、无额外 JS fetch。
- owner/ai 只有 ready thumbnail 才尝试 authed blob；失败成本可控。
- 修改范围保持在 diagramset、middleware、DiagramCard 以及必要的 router 注册。

## 4. 实施切片

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 后端 optional auth thumbnail route | AFK | — | US-1, US-2, US-3 | `go test ./pkg/api/diagramset/...` 覆盖 `ThumbnailRef` 权限；`go build` 编译路由 |
| S-2 | 前端 authed blob thumbnail | AFK | S-1 | US-1, US-4 | `cd web && npx tsc --noEmit` |
| S-3 | 文档、验证、提交 | AFK | S-1, S-2 | 全部 | `04-verification.md` 和 commit |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | 可选鉴权中间件 | 复用 JWT claims 和 context key |
| 代码（模块/接口级） | thumbnail route 使用 optional auth | 无 token 仍 public builtin-only，有 token 走可见范围 |
| 代码（模块/接口级） | DiagramCard blob thumbnail | 非 builtin 图用 authed blob `<img>`，失败兜底 |
| 代码（模块/接口级） | `fetchApiBlob` 导出 | 不改行为，只暴露既有 Bearer 注入 binary helper |
| 接口 | `GET /diagrams/:id/thumbnail` | 向后兼容地接受可选 Bearer |
| 配置 | 无 | 无新增配置 |
| 部署 | 无 | 不改部署脚本 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: `GET /api/v1/diagrams/:id/thumbnail`
- 请求: 可选 `Authorization: Bearer <token>`
- 响应: 可见且 ready 时返回 SVG；不可见、未 ready、对象缺失返回 404；Bearer 无效返回 401。匿名响应 public cache；鉴权响应 private cache。
- 兼容性: 无 token 的 builtin 请求保持原行为。

### 6.2 数据结构变更

- 无。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: public builtin 缩略图仍使用普通 `<img>` 和现有缓存头。
- 前端兼容: owner/ai 图 fetch 失败回到 GraphRenderer fit。
- 数据兼容: 不改任何表结构或对象 key。
- 部署兼容: 不改环境变量或部署脚本。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| JWT 解析逻辑重复导致 Auth/OptionalAuth 行为漂移 | 鉴权语义不一致 | 抽取共享 `parseBearerClaims` helper | 编译和后续 middleware 测试 |
| object URL 未释放 | 浏览器内存增长 | effect cleanup 统一 revoke | 本次用代码审查和 tsc 把关 |
| 无效 token 返回 401 导致 owner 图兜底渲染 | 过期登录态下少用预渲染 | 前端 catch 后 `thumbFailed`，不阻断图卡片 | 浏览器网络 401、console |

## 9. 回滚方案

### 9.1 回滚条件

- public builtin 缩略图出现 401/404 回归。
- owner 缩略图出现跨用户可读风险。
- 前端图卡片出现持续破图或内存泄漏迹象。

### 9.2 回滚步骤

1. 回滚本任务 commit。
2. 重新运行后端与前端验证命令。
3. 若需临时止血，保留前端原先 `source_kind === 'builtin'` gate，让 owner/ai 回到客户端渲染。

### 9.3 回滚影响

- owner/ai_generated 图恢复客户端渲染兜底，性能优化失效但可见性不退化。

## 10. 验证方案

### 10.1 构建验证

- `go build ./...`
- `cd web && npx tsc --noEmit`

### 10.2 测试验证

- `go test ./pkg/api/diagramset/...`

### 10.3 静态验证

- `go vet ./...`

### 10.4 冒烟验证

- 本任务按用户硬约束不碰 live stack，不做 puppeteer/live 冒烟。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 仅限 middleware、diagramset、必要 router 注册、DiagramCard，以及为复用 blob helper 的最小 `api.ts` 导出。
- 需补充事项: 无。
