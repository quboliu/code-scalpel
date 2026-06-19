# 02 现状分析

## 1. 当前实现位置

- `.agents/skills/frontend-verify/verify.cjs`: dev-time Puppeteer harness，已支持 Chromium 启动、登录态注入、console error 收集、`ctx.goto`、截图与 DOM 几何测量。
- `scripts/shot-cardview.cjs`: 现有临时 Cards/Map 截图脚本，硬编码 codeset ID，只服务截图评审，不适合作为通用冒烟门禁。
- `web/app/src/app/(dashboard)/codesets/[id]/graph/page.tsx`: `view=cards` 会进入 Cards 页面，并提供 `graph-view-map` / `graph-view-cards` 视图切换按钮。
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/*`: Cards 视图已有大量稳定 `data-testid`，适合做症状级检查。

## 2. 关键路径

1. 脚本启动 Chromium。
2. 如有 `CS_TOKEN` 则直接注入；否则用 `CS_EMAIL`/`CS_PASSWORD` 经 `CS_API_URL/auth/login` 获取 token。
3. 打开 `${CS_BASE_URL}/codesets/<id>/graph?view=cards`。
4. 等待 Cards shell/canvas 渲染。
5. 依次操作 Header、Sidebar、Knowledge mode、Learn mode、Filter panel。
6. 汇总 console error 与每个检查项结果，失败则 `process.exitCode = 1` 或退出非零。

## 3. 可复用选择器

- Cards shell: `ua-cards-dashboard-shell`、`ua-cards-dashboard-main`
- Structural canvas: `ua-cards-flow-wrap`
- View switch: `graph-view-switch`、`graph-view-map`、`graph-view-cards`
- Mode buttons: `ua-cards-mode-structural`、`ua-cards-mode-domain`、`ua-cards-mode-knowledge`
- Files tab/search: `ua-cards-sidebar-tab-files`、`ua-cards-sidebar-files-panel`、`ua-cards-file-search-input`
- Knowledge canvas/node/panel: `cards-knowledge-canvas`、`cards-knowledge-node-*`、`ua-cards-knowledge-info-panel`、`ua-cards-knowledge-relations`
- Learn: `ua-cards-persona-learn`、`ua-cards-learn-panel`、`ua-cards-learn-start`、`ua-cards-learn-active-step`
- Filter: `ua-cards-filter-button`、`ua-cards-filter-panel`

## 4. 已知问题与约束

- `.agents/skills/frontend-verify/verify.cjs` 属于 dev-time skill，但当前仓库已有该文件，可作为脚本依赖；脚本本身仍需放在仓库 `scripts/` 下。
- 现有 `scripts/package.json` 只声明 `puppeteer`，而 `verify.cjs` 会先尝试 `puppeteer-core`，失败后按 `scripts/node_modules/puppeteer-core` 兜底；本地依赖实际情况需要用 `--help` 和运行前检查验证。
- Knowledge 与 Learn 检查依赖真实数据内容。若目标 codeset 没有知识节点或 tour，脚本应报告明确的症状级失败，而不是静默跳过。
- 并行开发边界明确：不改 Cards UI 组件本体，不改 Project Overview，不碰主线 Learn 面板改动。

## 5. 影响上下游

- 上游: live 前端、API 登录、codeset 数据。
- 下游: 发布验证者和后续 CI/手工部署流程可复用该脚本作为部署后门禁。
- 兼容: 新脚本为新增入口，不影响现有构建、测试和运行路径。

## 6. 结论

现有 UI 已具备足够 test id，适合新增一个仓库内 Puppeteer 脚本作为 live parity smoke。实现应集中封装检查项和 JSON 摘要，避免将业务逻辑散落到 UI 组件。
