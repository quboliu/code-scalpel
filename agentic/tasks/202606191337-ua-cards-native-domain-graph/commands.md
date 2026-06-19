# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 获取 task-id 时间前缀 | 成功；得到 `202606191337` |
| 2 | `multi_agent_v1.spawn_agent` | 启动前端 Domain 模式 explorer | 成功；agent `019ee0f5-7df5-7663-bc90-e8559b409f9f` |
| 3 | `multi_agent_v1.spawn_agent` | 启动后端 DomainGraph 数据源 explorer | 成功；agent `019ee0f5-973b-7591-a2db-1590b1569eef` |
| 4 | `rg -n "graphViewMode|domain|Knowledge|Domain|PathFinder|Export|Tour|CardsGraphView|Cards.*Domain|knowledgeGraph" web/app/src ...` | 查找前端 Cards Domain/Knowledge 数据流 | 成功；输出较大，确认 Domain mode 和 PathFinder 位置 |
| 5 | `rg -n "graph/knowledge|knowledge|domain|Domain|lexicon|Artifact|Profile|Graph" pkg/api pkg/graph internal/models ...` | 查找后端候选数据源 | 成功 |
| 6 | `sed -n ... CardsDomainGraphCanvas.tsx CardsGraphView.tsx cardsUaKnowledgeApi.ts CardsGraphPage.tsx` | 阅读前端关键路径 | 成功 |
| 7 | `sed -n ... cardsUaGraphTypes.ts cardsUaGraphGuards.ts cardsDomainGraph.ts cardsDomainElkLayout.ts cardsPathFinder.ts` | 阅读 UA graph 合同与 Domain projection | 成功 |
| 8 | `apply_patch` | 创建任务文档 | 成功 |
| 9 | `apply_patch` | 新增后端 DomainGraph DTO、handler、builder、测试 | 成功 |
| 10 | `gofmt -w pkg/api/graph/domain_graph_test.go pkg/api/graph/domain_graph.go pkg/api/graph/domain_graph_builder.go pkg/api/graph/knowledge_graph_types.go pkg/api/graph/handler.go` | 格式化 Go 代码 | 成功 |
| 11 | `go test ./pkg/api/graph -run 'CardsUaDomain|DomainGraph'` | 跑后端 DomainGraph focused tests | 成功 |
| 12 | `go test ./pkg/api/graph` | 跑后端 graph 包测试 | 成功 |
| 13 | `apply_patch` | 新增前端 DomainGraph adapter/API/canvas/pathfinder/tour/export 接入和测试 | 成功 |
| 14 | `npm test -- ua-cards-domain-native-adapter.test.ts ua-cards-domain-source-api.test.ts ua-cards-pathfinder-feature.test.ts ua-cards-export-menu.test.ts` | 跑前端 Domain adapter/API/pathfinder/export targeted tests | 成功；4 个文件 24 个用例通过 |
| 15 | `npm run build` | 前端生产构建与类型检查 | 成功；仅有仓库既有 lint warnings |
| 16 | `npm test -- ua-cards-domain-mode.test.ts ua-cards-parity-smoke.test.tsx ua-cards-learn-panel-parity.test.tsx ua-cards-mobile-controls.test.tsx` | 跑 Cards parity 相关测试 | 成功；4 个文件 11 个用例通过 |
| 17 | `git diff --check` | 检查空白和 patch 格式问题 | 成功 |
| 18 | `docker compose -f deployments/docker-compose.yml up -d --no-deps --build server` | 部署后端 server | 成功；server healthy |
| 19 | `scripts/deploy-frontend-cached.sh` | 部署前端到 3000 | 成功 |
| 20 | `curl -fsS http://localhost:8080/health` | 验证后端健康 | 成功 |
| 21 | `curl -fsS -o /tmp/code-scalpel-graph-page.html -w '%{http_code} %{size_download}\n' http://localhost:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph` | 验证 3000 graph 页面 HTTP 可达 | 成功；`200 15763` |
| 22 | `CS_BASE_URL=... CS_API_URL=... CS_EMAIL=... CS_PASSWORD=*** CS_CODESET_ID=... node scripts/verify-ua-cards-parity.cjs` | 真实浏览器 Cards parity 冒烟 | 首次冷启动等待旧 selector 超时，warm 重跑成功 |
| 23 | `curl ... /api/v1/projects/971fb8c1-fad7-4a8a-b181-33132db7f064/graph/domain` | 验证后端 DomainGraph endpoint | 成功；`200`，700 节点、1173 边、107 layers |
| 24 | `npx tsx -e "import { adaptCardsUaDomainGraph } ..."` | 用 TS adapter 解析真实 DomainGraph payload | 成功；700 节点、1173 边、0 diagnostics |
| 25 | `node <<'NODE' ... frontend-verify withPage ...` | 自定义 Domain 模式症状级验证 | 首次失败；发现 native overview 继续走 ELK 导致 30 秒无节点 |
| 26 | `apply_patch` | 修复 native Domain overview：静态确定性概览布局，大 detail 静态兜底 | 成功 |
| 27 | `npm test -- ua-cards-domain-native-adapter.test.ts ua-cards-domain-source-api.test.ts ua-cards-domain-mode.test.ts ua-cards-pathfinder-feature.test.ts ua-cards-export-menu.test.ts` | 修复后重跑 Domain 相关前端测试 | 成功；5 个文件 28 个用例通过 |
| 28 | `npm run build` | 修复后重跑前端生产构建 | 成功；仅有仓库既有 lint warnings |
| 29 | `scripts/deploy-frontend-cached.sh` | 修复后重新部署前端 | 成功 |
| 30 | `CS_BASE_URL=... node scripts/verify-ua-cards-parity.cjs` | 修复后重跑标准 Cards parity 冒烟 | 成功；console error 为 0 |
| 31 | `node <<'NODE' ... frontend-verify Domain专项 ...` | 修复后 Domain native 专项冒烟 | 成功；107 个 native domain 节点、580 条 overview 边、PathFinder 701 个候选、console error 为 0 |
| 32 | `view_image /tmp/ua-cards-domain-native-clean.png` | 目视确认 Domain 专项截图 | 成功 |
