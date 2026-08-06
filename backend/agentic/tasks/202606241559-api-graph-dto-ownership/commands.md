# Commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '1,260p' /home/quboliu/.agents/skills/improve-codebase-architecture/SKILL.md` | 读取架构优化 skill 规则 | 成功 |
| 2 | `sed -n '1,260p' /home/quboliu/.agents/skills/improve-codebase-architecture/LANGUAGE.md` | 读取 Module / Interface / Seam / Adapter 术语规则 | 成功 |
| 3 | `git status --short --branch` | 确认工作区与分支状态 | 成功，`main` 与 `origin/main` 同步 |
| 4 | `sed -n '1,240p' CONTEXT.md` | 读取项目领域词表 | 成功 |
| 5 | `rg --files docs/adr agentic/tasks \| sed -n '1,120p'` | 查看 ADR 与任务文档索引 | 成功 |
| 6 | `sed -n '1,240p' docs/adr/0021-deterministic-map-layout.md` | 读取 graph map 相关 ADR | 成功 |
| 7 | `sed -n '1,240p' docs/adr/0027-graph-view-variants-same-route.md` | 读取 graph view variant 相关 ADR | 成功 |
| 8 | `rg -n "pkg/graph/neo4j\|graph/neo4j\|neo4jclient\|csneo4j\|neo4j\\." pkg/api/graph pkg/graph/query pkg/graph/readmodel --glob '*.go'` | 扫描 graph/readmodel seam 的 Neo4j DTO 泄漏点 | 成功 |
| 9 | `rg -n "neo4jclient\\.\|csneo4j\\.\|neo4j\\." pkg --glob '*.go'` | 扩大扫描 Neo4j DTO 使用面 | 成功，输出较长，确认 API graph 仍有响应 DTO 泄漏 |
| 10 | `rg -n "type .* struct\|interface \\{\|Reader interface\|Facts\|ReadModel\|DTO\|Entity\|Node\|Edge" pkg/graph/query pkg/graph/readmodel --glob '*.go'` | 查看 query/readmodel DTO 与 interface 现状 | 成功 |
| 11 | `sed -n '1,340p' pkg/api/graph/dto.go` | 查看 API graph response DTO | 成功 |
| 12 | `sed -n '700,820p' pkg/api/graph/service.go` | 查看旧 Neo4j graph helper | 成功 |
| 13 | `sed -n '1,120p' pkg/api/graph/query_graph_projection.go` | 查看 query DTO 到 API/Neo4j DTO projection | 成功 |
| 14 | `rg -n "KnowledgeGraph\|GraphResponse\|GraphData\|GraphNode\|GraphEdge\|Nodes \\[\\]neo4j\|Edges \\[\\]neo4j\|graphNodesFromNeo4j\|graphEdgesFromQuery\|graphNodesAsNeo4j" pkg/api/graph --glob '*.go'` | 定位 GraphResponse/QAGraphData 调用点 | 成功 |
| 15 | `sed -n '1,120p' pkg/graph/query/knowledge.go && sed -n '1,90p' pkg/graph/query/neo4jstore/knowledge_adapter.go && sed -n '1,80p' pkg/graph/query/neo4jstore/graph_data_adapter.go` | 确认 query-owned graph DTO 与 adapter 映射 | 成功 |
| 16 | `sed -n '200,270p' pkg/api/graph/service.go && sed -n '1700,1980p' pkg/api/graph/service.go` | 查看 GetProjectGraph 与 QA graph enrichment | 成功 |
| 17 | `sed -n '1,620p' pkg/api/graph/unified_qa_panels.go` | 查看 QA panel graph event 形状 | 成功 |
| 18 | `rg -n "graphNodesFromNeo4j\|graphNodeFromNeo4j\|layoutVersionFromNodes\\(" pkg/api/graph --glob '*.go'` | 确认旧 helper 是否仍被调用 | 成功，仅有定义 |
| 19 | `date +%Y%m%d%H%M` | 生成 task id 时间前缀 | 成功，输出 `202606241559` |
| 20 | `mkdir -p agentic/tasks/202606241559-api-graph-dto-ownership` | 创建任务文档目录 | 成功 |
| 21 | `apply_patch` | 创建 `01-requirements.md`、`02-current-state.md`、`03-design.md`、`commands.md` | 成功 |
| 22 | `apply_patch` | 新增 API-owned `GraphEdge`，调整 `GraphResponse` / `QAGraphData`，删除 Neo4j 反向 projection helper，并更新 builder/test 类型 | 成功 |
| 23 | `gofmt -w pkg/api/graph/dto.go pkg/api/graph/query_graph_projection.go pkg/api/graph/service.go pkg/api/graph/knowledge_graph_builder.go pkg/api/graph/layout_response_test.go pkg/api/graph/knowledge_graph_test.go pkg/api/graph/domain_graph_test.go` | 格式化 Go 文件 | 成功 |
| 24 | `rg -n "Edges\\s+\\[\\]neo4j\\.Edge\|Nodes\\s+\\[\\]neo4j\\.Node\|Edges\\s+\\[\\]neo4jclient\\.Edge\|Nodes\\s+\\[\\]neo4jclient\\.Node\|graphNodesAsNeo4j\|graphNodesFromNeo4j\|layoutVersionFromNodes\\(" pkg/api/graph --glob '*.go'` | 检查目标 response seam 是否仍引用 Neo4j graph DTO 或旧 helper | 成功，无命中（`rg` exit 1） |
| 25 | `rg -n "pkg/graph/neo4j\|neo4jclient\|neo4j\\." pkg/api/graph/dto.go pkg/api/graph/query_graph_projection.go pkg/api/graph/knowledge_graph_builder.go pkg/api/graph/domain_graph_test.go pkg/api/graph/knowledge_graph_test.go pkg/api/graph/layout_response_test.go --glob '*.go'` | 检查目标文件是否仍 import 或引用 Neo4j DTO | 成功，无命中（`rg` exit 1） |
| 26 | `git diff -- pkg/api/graph/dto.go pkg/api/graph/query_graph_projection.go pkg/api/graph/service.go pkg/api/graph/knowledge_graph_builder.go pkg/api/graph/layout_response_test.go pkg/api/graph/knowledge_graph_test.go pkg/api/graph/domain_graph_test.go` | 审查代码 diff | 成功 |
| 27 | `apply_patch` | 新增 `QAGraphData` JSON shape 测试 | 成功 |
| 28 | `gofmt -w pkg/api/graph/layout_response_test.go` | 格式化新增测试 | 成功 |
| 29 | `go test -count=1 ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel` | 运行目标测试 | 成功 |
| 30 | `go test -count=1 ./pkg/api/... ./pkg/agent/...` | 运行较宽 API/agent 回归测试 | 成功 |
| 31 | `go build ./cmd/server` | 构建 server | 成功 |
| 32 | `rg -n "Edges\\s+\\[\\]neo4j\\.Edge\|Nodes\\s+\\[\\]neo4j\\.Node\|Edges\\s+\\[\\]neo4jclient\\.Edge\|Nodes\\s+\\[\\]neo4jclient\\.Node\|graphNodesAsNeo4j\|graphNodesFromNeo4j\|layoutVersionFromNodes\\(" pkg/api/graph --glob '*.go'` | 验证后再次检查旧 DTO/helper 残留 | 成功，无命中（`rg` exit 1） |
| 33 | `git diff --check` | 检查 whitespace error | 成功 |
| 34 | `git status --short && git diff --stat` | 查看工作区文件列表与 diff 规模 | 成功 |
| 35 | `apply_patch` | 创建 `04-verification.md`、`05-delivery.md` 并补充 commands 记录 | 成功 |
