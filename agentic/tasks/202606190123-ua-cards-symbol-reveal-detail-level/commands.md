# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功；输出 `202606190123` |
| 2 | `git status --short --branch` | 检查分支和脏文件 | 成功；位于 `main`，只有两份既有无关脏文件 |
| 3 | `sed -n ... CardsGraphView.tsx / useCardsNavigation.ts` | 阅读 selectedNodeId 清空逻辑和 revealSelection 链路 | 成功 |
| 4 | `rg -n ... isNodeVisibleInPackageDetail / detailLevel` | 搜索 detail level 与可见性逻辑 | 成功 |
| 5 | `sed -n ... cardsVisibleGraph.ts / cardsDetailLevel.ts / tests` | 阅读 symbol 可见性、detail level helper 和既有测试 | 成功 |
| 6 | `rg -n ... nodeKinds / applyDetailLevel` | 查找 filter/detail level 更新入口 | 成功 |
| 7 | `sed -n ... CardsGraphView.tsx / useCardsFilters.ts / CardsDetailLevelToggle.tsx` | 确认 applyDetailLevel 可在 GraphView reveal wrapper 使用 | 成功 |
| 8 | `mkdir -p agentic/tasks/202606190123-ua-cards-symbol-reveal-detail-level` | 创建任务目录 | 成功 |
| 9 | `apply_patch` | 新增任务需求、现状、设计、验证、交付和命令文档 | 成功 |
| 10 | `apply_patch` | 新增 symbol reveal detail level 规则，改造 GraphView reveal wrapper，补 detail level 测试 | 成功 |
| 11 | `rg -n ... revealSelectionWithDetail / revealNodeWithDetail` | 检查 programmatic reveal 入口是否走 wrapper | 成功 |
| 12 | `npm test -- --run src/__tests__/codesets/ua-cards-detail-level.test.tsx src/__tests__/codesets/ua-cards-search-keyboard-navigation.test.tsx` | 运行目标单测 | 成功；2 个测试文件、11 个用例通过 |
| 13 | `git diff -- ...` | 复核核心代码 diff | 成功 |
| 14 | `apply_patch` | 清理测试中未使用类型返回字段 | 成功 |
| 15 | `npm test -- --run src/__tests__/codesets/ua-cards-detail-level.test.tsx src/__tests__/codesets/ua-cards-search-keyboard-navigation.test.tsx` | 再次运行目标单测 | 成功；2 个测试文件、11 个用例通过 |
| 16 | `npm run lint` | 前端 lint | 成功；仅有既有 warning |
| 17 | `npx tsc --noEmit` | 前端类型检查 | 成功 |
| 18 | `npm run build` | 前端生产构建 | 成功；仅有既有 warning |
| 19 | `scripts/deploy-frontend-cached.sh` | 部署最新 frontend 到 3000 | 成功；复用 deps image，重建并替换 `codescalpel-frontend` |
| 20 | `frontend-verify` 自定义脚本 | live 验证搜索 rendered symbol 后自动切 symbol detail level 并显示 InfoPanel | 成功；`StructClient` 详情显示，symbol detail level 激活，console error 为 0 |
| 21 | `view_image` | 查看 live 冒烟截图 | 成功；页面非空，截图有新手引导遮罩但 DOM 验证已通过 |
| 22 | `apply_patch` | 补充验证和交付文档 | 成功 |
| 23 | `git status --short --branch && git diff --stat && git diff -- ...` | 复核工作区和本任务 diff | 成功；仍有两份既有无关脏文件 |
| 24 | `git add ... && git status --short && git diff --cached --check && git diff --cached --name-only` | 暂存并检查本任务文件 | 成功；只暂存本任务文件，空白检查通过 |
| 25 | `git commit -m "fix(graph): 稳定 Cards 符号 reveal 详情" ... && git push` | 提交并推送本任务 | 成功；commit `26207a40`，推送 `3df34353..26207a40 main -> main` |
