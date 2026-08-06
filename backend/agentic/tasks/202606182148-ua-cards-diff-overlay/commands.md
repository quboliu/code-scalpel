# Commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M && git status --short --branch` | 确认任务时间前缀、分支和工作区状态 | 成功，生成前缀 `202606182148`，位于 `main` |
| 2 | `sed -n ... .agents/skills/frontend-verify/SKILL.md` | 读取前端真实浏览器验证流程 | 成功 |
| 3 | `sed -n ... useCardsDiffOverlay.ts / CardsGraphView.tsx / cardsModel.ts` | 分析 Cards Diff 当前实现 | 成功 |
| 4 | `sed -n ... CardsGraphView.tsx / CardsNodes.tsx / CardsDiffToggle.tsx` | 分析节点渲染与 Diff Toggle 接入点 | 成功 |
| 5 | `rg -n ... cards.module.css` | 搜索节点状态和 Diff 样式位置 | 成功 |
| 6 | `sed -n ... agentic/references/understand-anything/.../diff-analyzer.ts` | 对照 UA 原生 diff 语义 | 成功 |
| 7 | `sed -n ... web/app/src/__tests__/codesets/ua-cards-export-menu.test.tsx` | 查看既有测试文件路径 | 失败，文件不存在；后续改用实际测试目录 |
| 8 | `mkdir -p agentic/tasks/202606182148-ua-cards-diff-overlay` | 创建任务文档目录 | 成功 |
| 9 | `sed -n ... cardsViewUtils.ts / cardsVisibleGraph.ts` | 查看路径标准化和 Cards 工具函数 | 成功 |
| 10 | `npm run test -- ua-cards-diff-overlay.test.ts` | 运行 Diff Overlay 单测 | 首次通过；修复 Set 迭代兼容后再次通过 |
| 11 | `npx tsc --noEmit` | 类型检查 | 首次失败，原因是 TS 目标下不能直接遍历 Set；改为 `forEach` 后通过 |
| 12 | `npm run lint` | 前端 lint | 通过，仅有仓库既有 warning |
| 13 | `npm run build` | 前端生产构建 | 通过 |
| 14 | `scripts/deploy-frontend-cached.sh` | 使用依赖缓存镜像部署前端到 3000 | 通过，复用 `code-scalpel-deps:e4e0e23df019434a` |
| 15 | `curl -I --max-time 10 .../graph?view=cards&diffFiles=pkg/rag/context.go` | 验证 3000 页面可达 | HTTP 200 |
| 16 | `node <<'NODE' ... frontend-verify ... diffFiles=pkg/rag/context.go` | 真实浏览器验证基础 changed 高亮 | 通过，Diff 可开启，图例出现，changed 节点出现，console error 0 |
| 17 | `node <<'NODE' ... fetch geojson ...` | 从真实 geojson 选择跨文件关系丰富的验证文件 | 成功，选中 `pkg/agent/tool.go` |
| 18 | `node <<'NODE' ... frontend-verify ... diffFiles=pkg/agent/tool.go` | 真实浏览器验证 changed + affected 高亮 | 通过，图例显示 `已变化 (10)`、`受影响 (41)`，console error 0 |
| 19 | `view_image /tmp/ua-cards-diff-overlay-tool.png` | 检查真实浏览器截图 | 成功，确认 changed 与 affected 节点高亮可见 |
