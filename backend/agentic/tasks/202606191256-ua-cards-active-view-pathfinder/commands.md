# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 获取 task-id 时间前缀 | 成功；得到 `202606191256` |
| 2 | `sed -n ... CardsPathFinderModal.tsx / cardsPathFinder.ts / CardsGraphView.tsx / CardsKnowledgeGraphCanvas.tsx / CardsDomainGraphCanvas.tsx` | 阅读 PathFinder、Knowledge、Domain 当前实现 | 成功；确认 PathFinder 固定使用 structural viewNodes/viewEdges |
| 3 | `rg -n "CardsPathFinderModal|pathFinder|CardsKnowledgeGraphCanvas|CardsDomainGraphCanvas" ...` | 查找 PathFinder 调用链与相关状态 | 成功；确认 Domain active slice 状态在 canvas 内部 |
| 4 | `mkdir -p agentic/tasks/202606191256-ua-cards-active-view-pathfinder` | 创建任务目录 | 成功 |
| 5 | `apply_patch` | 创建任务文档 | 成功 |
| 6 | `apply_patch` | 实现 path source 抽象、modal 改造、Knowledge canvas path 高亮、GraphView 接线、locale 与测试 | 成功 |
| 7 | `npm test -- ua-cards-pathfinder-feature.test.ts` | 运行 PathFinder focused 单测 | 成功；1 个测试文件 / 7 个测试通过 |
| 8 | `npm test -- ua-cards-keyboard-shortcuts.test.tsx` | 回归 PathFinder 快捷键 | 成功；1 个测试文件 / 2 个测试通过 |
| 9 | `npm run build` | 本地 Next.js production build | 成功；存在仓库既有 lint warning，无构建错误 |
| 10 | `scripts/deploy-frontend-cached.sh` | 构建并部署前端镜像到 3000 | 成功；`codescalpel-frontend` 重建并启动 |
| 11 | `curl -s -o /tmp/cs-frontend-root.html -w '%{http_code}\n' http://localhost:3000` | 检查 3000 可达性 | 成功；返回 `200` |
| 12 | `docker ps --format ... | rg 'codescalpel-(frontend|server|postgres|neo4j)'` | 检查相关容器状态 | 成功；frontend up，server/postgres/neo4j healthy |
| 13 | `CS_BASE_URL=... CS_EMAIL=... CS_PASSWORD=... node scripts/verify-ua-cards-parity.cjs` | 桌面端 Cards 真实浏览器冒烟 | 成功；Knowledge 节点 `2148`，console error `0` |
| 14 | `CS_VIEWPORT=390x844 CS_BASE_URL=... CS_EMAIL=... CS_PASSWORD=... node scripts/verify-ua-cards-parity.cjs` | 移动端 Cards 真实浏览器冒烟 | 成功；Knowledge 节点 `2148`，console error `0` |
| 15 | `CS_BASE_URL=... node <<'NODE' ... edgeHighlighted by raw edge id ... NODE` | 初次验证 active-view PathFinder | 失败；临时脚本使用后端 raw edge id 查 DOM，断言对象错误 |
| 16 | `CS_BASE_URL=... node <<'NODE' ... highlightedEdges > 0 ... NODE` | 验证 Knowledge PathFinder 与 Domain fail-closed | 成功；Knowledge source/path hit/highlighted edge 通过，Domain disabled 通过，console error `0` |
| 17 | `git status --short --branch` | 检查工作区 | 成功；确认当前任务改动与 4 个既有无关脏文件并存 |
| 18 | `git diff --stat` | 检查 diff 范围 | 成功；确认当前切片集中在 Cards PathFinder 与任务文档 |
