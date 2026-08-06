# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status --short --branch` | 确认上一任务提交后工作区状态 | `main` 分支干净，跟踪 `origin/main` |
| 2 | `find agentic/references/understand-anything/understand-anything-plugin/packages/dashboard/src/components -maxdepth 2 -type f` | 查看 UA 组件清单 | 成功 |
| 3 | `find web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components -maxdepth 2 -type f` | 查看本地 Cards 组件清单 | 成功 |
| 4 | `rg -n "NodeInfo|Relationship|History|Trail|Breadcrumb|Search|Command|Onboarding|Tour|Mobile|Details|DetailsPanel|InfoPanel" ...` | 搜索 UA 与本地 Cards 相关能力 | 成功，输出较长 |
| 5 | `sed -n '1,260p' .../NodeInfo.tsx` | 阅读 UA NodeInfo 前半部分 | 成功 |
| 6 | `sed -n '260,620p' .../NodeInfo.tsx` | 阅读 UA NodeInfo 主体渲染 | 成功 |
| 7 | `sed -n '1,240p' .../CardsSelectionInfoPanel.tsx` | 阅读本地 InfoPanel | 成功 |
| 8 | `sed -n '1,220p' .../CardsRelationshipPanel.tsx` | 阅读本地关系说明面板 | 成功 |
| 9 | `sed -n '3380,3545p' .../cards.module.css` | 阅读本地关系面板样式 | 成功 |
| 10 | `sed -n '1,220p' .../CardsPanelPrimitives.tsx` | 阅读面板 primitive | 成功 |
| 11 | `rg -n "panel:|packageCohesion|oneHopNetwork|entityPath|degree|incoming|outgoing|loc|aggregated|rendered" .../locales.ts` | 定位面板文案 | 成功 |
| 12 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 输出 `202606180857` |
| 13 | `sed -n '320,380p' .../locales.ts` / `sed -n '690,750p' .../locales.ts` | 阅读中英文 panel locale | 成功 |
| 14 | `rg -n "panelBody|panelTitle|panelActionButton|kindPill|metricGrid|eyebrow" .../cards.module.css` | 定位 InfoPanel 相关样式 | 成功 |
| 15 | `sed -n '2548,2620p' .../cards.module.css && sed -n '3188,3235p' .../cards.module.css && sed -n '3330,3365p' .../cards.module.css` | 阅读面板标题、metric、pill 样式 | 成功 |
| 16 | `npm run lint` | 前端 lint | 成功；存在仓库既有 warning |
| 17 | `npx tsc --noEmit` | 前端 typecheck | 成功 |
| 18 | `npx vitest run src/__tests__/codesets/ua-cards-dashboard-shell.test.tsx` | 相关单测 | 成功，2 个测试通过 |
| 19 | `npm run build` | 本地 Next 生产构建 | 成功；存在仓库既有 warning |
| 20 | `docker compose -f deployments/docker-compose.yml up -d --no-deps --build frontend` | 只重建并部署 frontend | 成功，`codescalpel-frontend` 已替换并启动 |
| 21 | `docker compose -f deployments/docker-compose.yml ps frontend` | 确认 frontend 容器状态 | 成功，frontend Up，端口 `3000:3000` |
| 22 | `curl -fsS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards` | HTTP 冒烟 | 成功，HTTP 200 |
| 23 | `rg -n "data-testid|package-card|file-card|symbol-card|onClick|CardsNode" ...` | 查找 React Flow 节点选择器和测试 id | 成功 |
| 24 | `sed -n '1,110p' .../CardsNodes.tsx && sed -n '280,360p' .../CardsGraphView.tsx` | 阅读节点 DOM 与渲染逻辑 | 成功 |
| 25 | `rg -n "onNodeClick|handleNode|nodeClick|navigateToContext|revealSelection" ...` | 查找节点点击逻辑 | 成功 |
| 26 | `sed -n '118,145p' .../useCardsNavigation.ts` | 阅读真实 drill/click 交互 | 成功 |
| 27 | `frontend-verify withPage` | 真实点击 layer -> package -> file -> symbol 验证身份卡 | 失败，等待 `.react-flow__node-symbol-card` 超时；选中文件有 0 个已渲染符号，因此不会出现 symbol card |
| 28 | `frontend-verify withPage` | 用搜索 `Analyze` 直接定位 symbol 并验证身份卡 | 成功，源码路径、入边、出边均出现，`CONSOLE_ERRORS: 0`；截图 `/tmp/ua-cards-node-info-symbol-search-identity.png` |
| 29 | `view_image /tmp/ua-cards-node-info-file-identity.png` | 检查 file 身份卡截图 | 成功 |
| 30 | `view_image /tmp/ua-cards-node-info-symbol-search-identity.png` | 检查 symbol 身份卡截图 | 成功 |
| 31 | `git status --short --branch` / `git diff --stat` / `git diff -- ...` | 复查改动范围 | 成功，确认改动集中在 InfoPanel、样式、locale 和任务文档 |
