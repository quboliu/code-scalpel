# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `multi_agent_v1.spawn_agent` | 并行调研后端 Neo4j/GraphResponse 可派生字段 | 已启动 explorer `Avicenna` |
| 2 | `multi_agent_v1.spawn_agent` | 并行调研 UA 源码 KnowledgeGraph 数据结构和消费字段 | 已启动 explorer `Copernicus` |
| 3 | `date +%Y%m%d%H%M && git status --short --branch` | 生成 task-id 并核对工作区 | 成功，输出 `202606190422`，仅有两个既有无关脏文件 |
| 4 | `sed -n ... pkg/api/graph/knowledge_graph.go ...` | 阅读当前 204 占位端点、GraphResponse、GetProjectGraph | 成功 |
| 5 | `rg "func \\(.*GetProjectGraph\|type GraphData\|type Node\|type Edge\|GetProjectGraph" ...` | 定位 Neo4j graph 结构体和查询函数 | 成功 |
| 6 | `rg "type CardsUaKnowledge\|CARDS_UA_KNOWLEDGE\|knowledgeMeta\|CardsUaGraph" ...` | 阅读前端 UA graph contract 和测试 | 成功 |
| 7 | `mkdir -p agentic/tasks/202606190422-ua-knowledge-producer-v1` | 创建任务目录 | 成功 |
| 8 | `multi_agent_v1.wait_agent` | 等待后端 GraphResponse 调研结果 | 成功，确认 v1 可派生，但长期建议专用 producer 查询 |
| 9 | `multi_agent_v1.wait_agent` | 等待 UA 源码 KnowledgeGraph 调研结果 | 成功，确认 UA 原生 knowledge graph 需要支持 `related` 边 |
| 10 | `gofmt -w pkg/api/graph/knowledge_graph.go pkg/api/graph/knowledge_graph_test.go` | 格式化后端 producer 与测试 | 成功 |
| 11 | `go test ./pkg/api/graph` | 首轮后端 graph 包测试 | 失败；新 helper `intFromAny` 与既有 helper 同名但签名不同 |
| 12 | `npm test -- --run src/__tests__/codesets/ua-cards-graph-contracts.test.ts src/__tests__/codesets/ua-cards-knowledge-native-adapter.test.ts src/__tests__/codesets/ua-cards-knowledge-source-api.test.ts` | 首轮 Cards UA 契约测试 | 成功，3 个文件 18 个测试 |
| 13 | `gofmt -w ... && go test ./pkg/api/graph` | 修复 helper 命名后重跑后端测试 | 成功 |
| 14 | `npm test -- --run ...` | 加入 `related` knowledge 边后重跑前端契约测试 | 成功，3 个文件 18 个测试 |
| 15 | `rg "typecheck|tsc" -n package.json web/app/package.json` | 查找前端类型检查脚本 | 失败；仓库根没有 `package.json`，改用 `web/app` 下直接执行 `npx tsc --noEmit` |
| 16 | `npx tsc --noEmit` | 前端类型检查 | 成功 |
| 17 | `docker compose -f deployments/docker-compose.yml ps` | 部署前检查 live 栈状态 | 成功 |
| 18 | `docker compose -f deployments/docker-compose.yml up -d --build server` | 重建并部署后端 server | 成功，server healthy |
| 19 | `scripts/deploy-frontend-cached.sh` | 重建并部署 3000 前端 | 成功，build 仅有既有 lint warning |
| 20 | `docker compose -f deployments/docker-compose.yml ps server frontend` | 检查 server/frontend 状态 | 成功 |
| 21 | `curl -sS -o /tmp/cs-home.out -w '%{http_code}\\n' http://127.0.0.1:3000/codesets/.../graph?view=cards` | 检查前端页面 HTTP 状态 | 成功，200 |
| 22 | `curl ... /api/v1/projects/.../graph/knowledge | python3 ...` | 真实请求 UA KnowledgeGraph endpoint 并打印结构摘要 | 成功，`kind=knowledge`，1775 节点，4002 边 |
| 23 | `frontend-verify` 浏览器脚本，`CS_API_URL=http://127.0.0.1:8080` | 首次浏览器验证 | 失败；harness 需要 API 基址带 `/api/v1`，否则 login 404 |
| 24 | `frontend-verify` 浏览器脚本，等待 `cards-knowledge-canvas` | 第二次浏览器验证 | 失败；30 秒固定等待超时，改用诊断脚本继续取证 |
| 25 | `frontend-verify` 诊断脚本 + 截图 `/tmp/ua-knowledge-producer-v1-diagnose.png` | 诊断 Knowledge 视图真实渲染 | 成功，点击后 canvas 存在，1775 节点，4002 边，console error 0 |
| 26 | `frontend-verify` 最终指标脚本 | 最终浏览器症状级验证 | 成功，canvas 1140x801，1775 节点，4002 边，warning 0，console error 0 |
| 27 | `gofmt -w pkg/api/graph/knowledge_graph.go pkg/api/graph/knowledge_graph_builder.go pkg/api/graph/knowledge_graph_types.go pkg/api/graph/knowledge_graph_test.go && go test ./pkg/api/graph` | 拆分 handler / DTO / builder 后重跑后端测试 | 成功 |
| 28 | `npm test -- --run src/__tests__/codesets/ua-cards-graph-contracts.test.ts src/__tests__/codesets/ua-cards-knowledge-native-adapter.test.ts src/__tests__/codesets/ua-cards-knowledge-source-api.test.ts` | 拆分后重跑前端契约测试 | 成功，3 个文件 18 个测试 |
| 29 | `npx tsc --noEmit` | 拆分后重跑前端类型检查 | 成功 |
| 30 | `docker compose -f deployments/docker-compose.yml up -d --build server` | 拆分后重新部署后端 server | 成功，server healthy |
| 31 | `curl ... /api/v1/projects/.../graph/knowledge | python3 ...` | 重新部署后验证 API 输出摘要 | 成功，`kind=knowledge`，1775 节点，4002 边 |
| 32 | `frontend-verify` 重新部署后浏览器指标脚本 | 重新部署后验证 Cards Knowledge 视图 | 成功，1775 节点，4002 边，warning 0，console error 0 |
