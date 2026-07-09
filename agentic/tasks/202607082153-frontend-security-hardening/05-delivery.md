# 05 交付

## 已交付

1. 渲染错误兜底
   - 新增 `src/components/common/ErrorBoundary.tsx` class boundary，`componentDidCatch` 记录错误，带重试按钮。
   - 新增 `src/app/(dashboard)/error.tsx`、`src/app/global-error.tsx`、`src/app/not-found.tsx`。
   - 新增 codeset 详情与 graph loading 骨架。
   - 三大图视图入口、Cards 内层、GraphRenderer、Draw PreviewPanel 接入局部边界。

2. SVG 消毒
   - `sanitizeDrawioSvg` 抽为通用 `sanitizeSvg`，保留 draw.io 兼容导出。
   - Mermaid / Graphviz / ServerRenderPreview / GraphRenderer / Draw PreviewPanel 5 个 SVG 注入点全部先消毒。
   - Mermaid `securityLevel` 收紧为 `strict`。
   - `dompurify` 与 `@types/dompurify` 显式声明；移除未使用 `@testing-library/jest-dom`。

3. `/api/draw/render` 鉴权
   - 保留独立 PlantUML sidecar 代理入口，采用方案 B。
   - POST 前置 `readSessionToken` + `validateCsrf`；无凭证 401，同 `/api/cs` envelope。
   - draw workbench 调用端补 `X-CSRF-Token` 与 `credentials: 'same-origin'`。

4. 卫生清理
   - Dockerfile runner 使用内置 `node` 用户运行，复制产物归属 `node:node`，保留 entrypoint 可执行与 `public/__cs-config.js` 可写。
   - Vitest 排除 `e2e/**`，避免 Playwright spec 被 Vitest 误收集。
   - 删除已复核 0 引用死代码：`code-ticker-background.tsx`、`home/anatomy/*`、`components/ui/language-toggle.tsx`、`components/workbench/BucketExplorer.tsx`、`TagManagerDialog.tsx`、`DocEditor.tsx`。

## 验证结果

- `npm run typecheck`：通过。
- `npm run test`：通过，119 files / 609 tests。
- `npm run build`：通过，仅保留既有 lint warnings。
- `npm ci --offline --ignore-scripts --dry-run`：通过。
- 分项 commit：已尝试；当前环境的 git index 位于工作区外的只读 `.git/worktrees/...`，创建 `index.lock` 失败，因此未能本地 commit；未 push。

## 组长浏览器验收指引

- 路由错误页：访问任意不存在路由，确认 `data-testid="app-not-found"`；临时制造 dashboard route throw，确认 `data-testid="dashboard-route-error"` 与 `dashboard-route-error-retry`。
- 图视图局部边界：在对应视图临时 `throw new Error('boundary-test')`，确认页面不白屏。
  - Explorer：`data-testid="explorer-graph-error-boundary"`
  - MapLibre：`data-testid="map-libre-error-boundary"`
  - Cards 外层：`data-testid="cards-graph-error-boundary"`
  - Cards 内层：`data-testid="ua-cards-graph-error-boundary"`
  - Markdown/diagram 图渲染：`data-testid="graph-renderer-error-boundary"`
  - Draw 预览：`data-testid="draw-preview-error-boundary"`
- Loading 骨架：codeset 详情 `data-testid="codeset-detail-loading"`；graph 路由 `data-testid="codeset-graph-loading"`。
- SVG 安全：在 Mermaid/Graphviz/D2/PlantUML/Draw Preview 注入含 `<script>`、`onload=`、外链 `<image href="http://evil">` 的 SVG，DOM 中应无脚本、事件属性、外链 href，正常图形仍渲染。
- `/api/draw/render`：无 cookie/CSRF POST 应返回 401 envelope；登录态 Draw PlantUML 预览应正常，Network 请求包含 `X-CSRF-Token`。
- Docker：部署后进容器确认 `id -u` 非 0，并确认 entrypoint 可写 `/app/public/__cs-config.js`。
