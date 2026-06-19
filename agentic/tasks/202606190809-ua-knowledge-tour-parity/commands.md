# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成 task-id 时间戳 | 成功，`202606190809` |
| 2 | `git status --short --branch` | 确认当前分支与工作区状态 | 成功，`main...origin/main`，仅有两个既有无关脏文件 |
| 3 | `find -L agentic/references/understand-anything ...` / `rg ...` | 定位 UA 最新源码和 dashboard/core tour 相关文件 | 成功，参考软链为 `/home/quboliu/WorkSpace/Test/Understand-Anything` |
| 4 | `sed -n ... cardsTour.ts useCardsTour.ts CardsLearnPanel.tsx` | 阅读本仓当前 LearnPanel 与 tour hook | 成功，确认只基于结构图 layer 派生 tour |
| 5 | `sed -n ... knowledge_graph_builder.go knowledge_graph_test.go cardsUaKnowledgeAdapter.ts` | 阅读后端 Knowledge producer 和前端 adapter | 成功，确认后端只产 1 步 tour，前端 adapter 丢弃 tour |
| 6 | sub-agent `Socrates` | 并行对照 UA 后续可推进切片 | 成功，建议后续优先做 Knowledge 搜索/高亮、History drill 语义、导出与 provenance |
| 7 | `apply_patch ... knowledge_graph_builder.go knowledge_graph_semantic_assets.go knowledge_graph_test.go` | 实现后端 Knowledge tour 启发式生成并补测试 | 成功 |
| 8 | `apply_patch ... cardsKnowledgeGraph.ts cardsUaKnowledgeAdapter.ts cardsTour.ts useCardsTour.ts CardsGraphView.tsx CardsSidebar.tsx CardsLearnPanel.tsx CardsProjectOverviewPanel.tsx` | 前端保留并消费原生 Knowledge tour，复用 LearnPanel 与 tour hook | 成功 |
| 9 | `gofmt -w pkg/api/graph/knowledge_graph_builder.go pkg/api/graph/knowledge_graph_semantic_assets.go pkg/api/graph/knowledge_graph_test.go` | 格式化 Go 文件 | 成功 |
| 10 | `go test ./pkg/api/graph -run 'KnowledgeGraph|CardsUaKnowledge'` | 验证 KnowledgeGraph producer 与语义资产合并测试 | 成功 |
| 11 | `cd web/app && npm test -- ua-cards-knowledge-native-adapter.test.ts ua-cards-learn-panel-parity.test.tsx ua-cards-tour-highlight.test.tsx ua-cards-diff-summary-panel.test.tsx ua-cards-knowledge-source-api.test.ts` | 验证前端 adapter、LearnPanel、tour hook 与相关面板 | 成功，5 个测试文件 21 个测试通过 |
| 12 | `cd web/app && npm run build` | 前端生产构建 | 首次因 TypeScript null narrowing 失败；修正 `cardsTour.ts` 后成功，仅保留既有 lint warning |
| 13 | `docker compose -f deployments/docker-compose.yml up -d --build server frontend` | 部署后端与前端到 3000 | 首次因 Docker Hub `golang:1.25.11-alpine` metadata 请求超时失败；重试后成功 |
| 14 | Node `fetch /api/v1/projects/.../graph/knowledge` | 验证 live Knowledge API 的 tour 产物 | 成功，HTTP 200，2148 nodes，4593 edges，1 layer，12 tour steps |
| 15 | `frontend-verify` Puppeteer 脚本 | 真实 3000 页面验证 Knowledge Learn tour | 首次发现 active step 区域缺少“5 节点”metric，但节点选中、邻居高亮、详情面板并存正常 |
| 16 | `apply_patch ... CardsLearnPanel.tsx cards.module.css` | active step 补显示 `metricLabel`，并添加局部样式 | 成功 |
| 17 | `cd web/app && npm test -- ua-cards-knowledge-native-adapter.test.ts ua-cards-learn-panel-parity.test.tsx ua-cards-tour-highlight.test.tsx ua-cards-diff-summary-panel.test.tsx ua-cards-knowledge-source-api.test.ts` | 回归前端相关测试 | 成功，5 个测试文件 21 个测试通过 |
| 18 | `cd web/app && npm run build` | 回归前端生产构建 | 成功，仅保留既有 lint warning |
| 19 | `docker compose -f deployments/docker-compose.yml up -d --build frontend` | 部署最新前端到 3000 | 成功，Compose 同时重建缓存命中的 server/decompiler 并替换 frontend |
| 20 | `docker compose -f deployments/docker-compose.yml ps server frontend` | 确认服务状态 | 成功，frontend `Up`，server `Up (healthy)` |
| 21 | `frontend-verify` Puppeteer 脚本 | 最终真实页面症状级验证 | 成功，Knowledge tour 启动后 active step 显示“5 节点”，选中 `file:.../pkg/api/doccreation/dto.go`，邻居高亮 74，KnowledgeInfoPanel 并存，console error 为 0 |
| 22 | `git diff --check` | 提交前检查空白错误 | 成功，无输出 |
