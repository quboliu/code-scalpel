# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status --short --branch` | 查看当前分支和脏文件 | 成功；main 分支，存在 4 个无关历史脏文件 |
| 2 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功；输出 `202606190907` |
| 3 | `rg -n "navigateToNode\|goBackNode\|navigateToHistoryIndex\|nodeHistory\|Breadcrumb\|Escape" agentic/references web/app -S` | 初步核查 UA 与本地导航语义 | 成功 |
| 4 | `sed -n ... useCardsNavigation.ts / cardsNavigationHistory.ts / useCardsKeyboardShortcuts.ts` | 阅读本地导航实现 | 成功 |
| 5 | `tool_search_tool` | 发现 sub-agent 工具 | 成功 |
| 6 | `multi_agent_v1.spawn_agent` | 并行调研 UA drill/history 语义 | 成功；agent Carver |
| 7 | `rg --files web/app/src/__tests__ \| rg 'cards.*history\|cards.*navigation\|ua-cards'` | 定位 Cards 相关测试 | 成功 |
| 8 | `find/ls/sed` | 定位 UA 软链接和已完成导航历史任务 | 成功；UA 位于 `agentic/references/understand-anything` |
| 9 | `multi_agent_v1.spawn_agent` | 并行调研 UA 节点组件差距 | 成功；agent Aristotle |
| 10 | `sed -n ... ContainerNode.tsx / PortalNode.tsx / StepNode.tsx / CardsKnowledgeGraphCanvas.tsx` | 阅读 UA 与本地 Knowledge/节点组件实现 | 成功 |
| 11 | `sed -n ... DomainGraphView.tsx / CardsDomainGraphCanvas.tsx / cardsDomainGraph.ts` | 阅读 UA 与本地 Domain 视图实现 | 成功 |
| 12 | `sed -n ... GraphView.tsx / CardsGraphCanvas.tsx / cardsModel.ts / CardsNodes.tsx` | 阅读 UA portal 和本地 structural graph 实现 | 成功 |
| 13 | `mkdir -p agentic/tasks/202606190907-ua-cards-layer-portal-parity` | 创建任务目录 | 成功 |
| 14 | `apply_patch` | 新增任务需求、现状、设计、验证、交付文档 | 成功 |
| 15 | `apply_patch` | 实现 Cards layer portal 模型、渲染、导航和本地化 | 成功 |
| 16 | `cd web/app && npm test -- ua-cards-model.test.ts ua-cards-navigation-history.test.ts` | 运行模型与导航 targeted 测试 | 首次失败；`onNodeClick` 对缺少 `data` 的测试节点读取 `node.data.kind` 崩溃 |
| 17 | `apply_patch` | 修复 `onNodeClick` 对 `node.data` 的兼容保护 | 成功 |
| 18 | `cd web/app && npm test -- ua-cards-model.test.ts ua-cards-navigation-history.test.ts` | 重新运行模型与导航 targeted 测试 | 成功；2 files / 12 tests passed |
| 19 | `cd web/app && npm test -- ua-cards-model.test.ts ua-cards-navigation-history.test.ts ua-cards-search-mode.test.ts ua-cards-selection-info-panel.test.tsx ua-cards-parity-smoke.test.tsx` | 运行相邻 Cards 回归测试 | 成功；5 files / 23 tests passed |
| 20 | `cd web/app && npm run build` | 前端生产构建 | 首次失败；`locale.filters.portal` 缺失导致 TypeScript 报错 |
| 21 | `apply_patch` | 补齐 `filters.portal` 中英文文案 | 成功 |
| 22 | `cd web/app && npm run build` | 重新运行前端生产构建 | 成功；仅有既有 lint warning |
| 23 | `apply_patch` | 将 PortalCard 连接数文案改为使用本地化 metric | 成功 |
| 24 | `cd web/app && npm test -- ua-cards-model.test.ts ua-cards-navigation-history.test.ts ua-cards-search-mode.test.ts ua-cards-selection-info-panel.test.tsx ua-cards-parity-smoke.test.tsx && npm run build` | 最终测试和构建 | 成功；5 files / 23 tests passed，build passed |
| 25 | `scripts/deploy-frontend-cached.sh` | 部署最新前端到 3000 | 成功；frontend 容器重建并启动 |
| 26 | `docker compose -f deployments/docker-compose.yml ps server frontend` | 检查服务状态 | 成功；frontend Up，server healthy |
| 27 | `frontend-verify` / Puppeteer live script | 真实 Cards 页面冒烟验证 | 成功；React Flow 渲染，console error 0，截图 `/tmp/ua-cards-layer-portal-live.png` |
| 28 | `frontend-verify` / Puppeteer interaction script | 关闭 onboarding 后点击 layer 做交互冒烟 | 成功；layer view 29 nodes / 39 edges / 7 portal-like nodes，console error 0，截图 `/tmp/ua-cards-layer-portal-layer-live.png` |
