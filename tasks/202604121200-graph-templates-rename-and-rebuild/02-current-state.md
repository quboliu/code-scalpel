# 现状分析

## 文档信息

- Task ID: 202604121200-graph-templates-rename-and-rebuild
- 日期: 2026-04-12

## 项目总览

仓库为 Go 后端 + Next.js 前端的语义分析与代码图谱平台。

- 后端入口：`server/`、`pkg/api/`、`internal/`，使用 Gin + Postgres，模板模块在 `pkg/api/template/` 与 `internal/models/template*.go`。
- 前端入口：`web/app/`，Next.js 14 App Router，使用 TanStack Query；Dashboard 全局布局在 `web/app/src/components/layout/immersive-mode.tsx`，主滚动容器是 `<main class="...overflow-auto...">`。
- 部署：通过 `deployments/`（Docker Compose）将 frontend / backend / db / worker 等服务统一编排。
- 模板/图表集功能：列表页 `web/app/src/app/(dashboard)/graph-templates/page.tsx` + 详情页 `[templateId]/page.tsx` + 共享组件 `web/app/src/components/templates/template-list.tsx`，后端通过 `/api/v1/templates`（`pkg/api/template/handler.go`）提供分页查询与 `engine_counts`。

## 关键代码路径

- 列表渲染与过滤：`web/app/src/components/templates/template-list.tsx:39` 起，`useInfiniteQuery` 的 queryKey 仅依赖 `kind`，未把 `engineFilter` 计入；过滤是 `allTemplates.filter(...)` 的纯客户端实现（`template-list.tsx:72`）。
- 引擎过滤按钮：`template-list.tsx:220-243`，按钮存在性依赖 `engine_counts`，但点击后只切换 `engineFilter` state，不会触发新的 API 请求。
- 滚动监听：`template-list.tsx:116-146`，挂在 `document.querySelector('main')` 上，按 `scrollTop / scrollHeight` 距底部 600px 触发 `fetchNextPage()`。
- 卡片预览：`template-list.tsx:305-343`，`<GraphRenderer interactionMode="static" .../>`，由 `web/app/src/components/graph-renderer/index.tsx:83` 起的 `overflow-hidden pointer-events-none [&_*]:pointer-events-none` 把内部所有节点的指针事件关掉。
- 后端列表接口：`pkg/api/template/handler.go:60` 起，已经支持 `engine` 查询参数与 `engine_counts`（仅在 `page == 1` 返回）。
- i18n 字符串：`web/app/src/lib/i18n.tsx`，包含中英文两份字典；`图形模板` 出现在第 813、1102、1106、1114 行（中文字典）。

## 数据流 / 调用链

1. 用户进入 `/graph-templates` → `GraphTemplatesPage` → `<TemplateList kind="diagram" />`。
2. `useInfiniteQuery` 第一次调用 `api.templates.list({ kind: 'diagram', page: 1 })`，后端在 `page=1` 时附带 `engine_counts`。
3. UI 用 `engine_counts` 渲染过滤按钮；用户点击 Mermaid → `setEngineFilter('mermaid')` → `filteredTemplates` 在已加载的 30 条里筛选；如果首页 30 条里没有 Mermaid，则呈现“还没有模板”。
4. 滚动 `<main>` 时触发 `check()`，距底部 < 600px 调用 `fetchNextPage()` 加载第 2 页（page+1）。

## 与本次需求相关的模块

- `web/app/src/lib/i18n.tsx`：4 处“图形模板”需要重命名为“图表集”。
- `web/app/src/components/templates/template-list.tsx`：过滤逻辑、queryKey、滚动监听都需要审视。
- `web/app/src/components/graph-renderer/index.tsx`：静态模式已就绪，不需重写。
- `pkg/api/template/handler.go`、`service.go`：已支持 `engine` 过滤，无需改动。

## 已知问题与根因

1. **“还没有模板” 误报**：`engineFilter` 没有进入 React Query 的 queryKey，过滤完全发生在客户端。当 Mermaid 模板分布在第 2、3 页时，首页加载完后用户点击过滤即看到空列表，且无限滚动也不会再被触发（因为 `filteredTemplates.length === 0` → 不再渲染列表，主滚动容器没有可滚动空间，scroll 检查不会再触发）。
2. **滚轮浏览失效**：受 #1 牵连。用户在过滤态下尝试滚动，没有可滚动空间，于是“滚轮无法触发浏览”；同时初始 `check()` 在 `<main>` 还未挂载完成时执行，可能导致 `target` 拿到的是 `window`，进入错误路径。`useEffect` 的依赖里没有 `engineFilter`，过滤状态变化不会重新装载监听。
3. **命名不统一**：当前页面与导航使用“图形模板”，需要改为“图表集”。

## 可能受影响的上下游

- 文档模板页 `/templates`（`document` kind）共享同一 `TemplateList` 组件，本次改动需要保持其行为一致。
- `templates.subtitle`、`templates.createDescription` 字符串同时被两个页面使用，重命名需考虑文档模板页的可读性。
- `engine_counts` 仍然需要保持“跨过滤的总览数据”，否则按钮会随着过滤变动数量。
