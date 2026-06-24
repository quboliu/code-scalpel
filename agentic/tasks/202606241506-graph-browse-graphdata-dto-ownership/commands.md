# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '1,260p' /home/quboliu/.agents/skills/improve-codebase-architecture/SKILL.md` | 读取架构优化 skill 指引 | 成功 |
| 2 | `sed -n '1,220p' /home/quboliu/.agents/skills/improve-codebase-architecture/LANGUAGE.md` | 读取架构术语约束 | 成功 |
| 3 | `git status --short --branch` | 查看当前分支状态 | 成功，`main` 与 `origin/main` 同步 |
| 4 | `git log -6 --oneline --decorate` | 查看最近提交上下文 | 成功，上一提交为 `09491393` |
| 5 | `rg -n "Graph View Variant|世界坐标|KnowledgeGraph|IR|GraphBrowse|Package Island|Layout" CONTEXT.md docs/adr/0021-deterministic-map-layout.md docs/adr/0023-graph-map-visualization.md docs/adr/0027-graph-view-variants-same-route.md docs/adr/0016-unified-agent-harness.md` | 读取 graph 视图相关领域/ADR 片段 | 成功 |
| 6 | `sed -n '1,90p' pkg/graph/query/graph_browse.go && sed -n '1,90p' pkg/graph/query/neo4jstore/graph_browse_adapter.go` | 查看 GraphBrowse interface 和 adapter | 成功 |
| 7 | `sed -n '1,130p' pkg/graph/query/memstore/graph_browse_fake.go && sed -n '1,120p' pkg/graph/query/memstore/graph_browse_fake_test.go` | 查看 GraphBrowse fake 和测试 | 成功 |
| 8 | `rg -n "ProjectGraph\\(|SubgraphByEntityIDs\\(|SubgraphByNames\\(|GraphBrowseReader|GraphBrowseFake|subgraphFetcher" pkg/api/graph pkg/graph/query pkg/agent --glob '*.go'` | 搜索 GraphData 方法影响范围 | 成功 |
| 9 | `sed -n '210,255p' pkg/api/graph/service.go && sed -n '1935,1970p' pkg/api/graph/service.go` | 查看 ProjectGraph 和 legacy QA graph enrichment | 成功 |
| 10 | `sed -n '140,170p' pkg/api/graph/unified_qa.go && sed -n '60,90p' pkg/api/graph/unified_qa_panels.go && sed -n '535,565p' pkg/api/graph/unified_qa_panels.go` | 查看 unified QA subgraph 注入和 panel enrichment | 成功 |
| 11 | `sed -n '1,130p' pkg/api/graph/qa_subgraph_readmodel_test.go && sed -n '145,180p' pkg/api/graph/unified_qa_panels_test.go && sed -n '305,330p' pkg/api/graph/unified_qa_panels_test.go` | 查看 QA graph 测试 fixture | 成功 |
| 12 | `sed -n '1,125p' pkg/api/graph/graph_browse_readmodel_test.go` | 查看 GraphBrowse API readmodel 测试 | 成功 |
| 13 | `rg -n "graphNodesFromQuery|graphEdgesFromQuery|layoutVersionFromQueryNodes|graphResponseFromKnowledgeFacts" pkg/api/graph --glob '*.go'` | 查找 query graph conversion helper | 成功 |
| 14 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，输出 `202606241506` |
| 15 | `mkdir -p agentic/tasks/202606241506-graph-browse-graphdata-dto-ownership` | 创建任务文档目录 | 成功 |
| 16 | `apply_patch` | 创建 `01-requirements.md`、`02-current-state.md`、`03-design.md`、`commands.md` | 成功 |
| 17 | `apply_patch` | 迁移 GraphBrowse GraphData 方法、adapter、fake、API 和 QA panel 类型 | 成功 |
| 18 | `gofmt -w pkg/graph/query/graph_browse.go pkg/graph/query/neo4jstore/knowledge_adapter.go pkg/graph/query/neo4jstore/graph_data_adapter.go pkg/graph/query/neo4jstore/graph_browse_adapter.go pkg/graph/query/memstore/graph_browse_fake.go pkg/graph/query/memstore/graph_browse_fake_test.go pkg/api/graph/service.go pkg/api/graph/knowledge_graph.go pkg/api/graph/unified_qa.go pkg/api/graph/unified_qa_panels.go pkg/api/graph/qa_subgraph_readmodel_test.go pkg/api/graph/unified_qa_panels_test.go pkg/api/graph/graph_browse_readmodel_test.go` | 格式化 Go 文件 | 成功 |
| 19 | `rg -n "ProjectGraph\\(|SubgraphByEntityIDs\\(|SubgraphByNames\\(|subgraphFetcher|neo4jclient\\.GraphData|neo4j\\.GraphData" pkg/graph/query pkg/api/graph --glob '*.go'` | 初步复查 GraphBrowse / GraphData 引用 | 成功 |
| 20 | `rg -n "graphNodesFromQuery|graphEdgesFromQuery|graphNodesAsNeo4j|layoutVersionFromQueryNodes|mapGraphData" pkg/api/graph pkg/graph/query/neo4jstore --glob '*.go'` | 查看 query graph conversion helper 使用点 | 成功 |
| 21 | `go test -count=1 ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel` | 目标包测试 | 失败，`unified_qa.go` 缺少 `pkg/graph/query` import |
| 22 | `apply_patch` | 补齐 `unified_qa.go` 的 query import | 成功 |
| 23 | `gofmt -w pkg/api/graph/unified_qa.go && go test -count=1 ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel` | 修复后重跑目标包测试 | 成功 |
| 24 | `go test -count=1 ./pkg/api/... ./pkg/agent/...` | API 与 agent 回归测试 | 成功 |
| 25 | `go build ./cmd/server` | server 构建验证 | 成功 |
| 26 | `git diff --check` | whitespace 检查 | 成功 |
| 27 | `rg -n "ProjectGraph\\(.*neo4jclient\\.GraphData|SubgraphByEntityIDs\\(.*neo4jclient\\.GraphData|SubgraphByNames\\(.*neo4jclient\\.GraphData|SubgraphsByEntityIDs\\s+map\\[string\\]\\*neo4jclient\\.GraphData|SubgraphsByNames\\s+map\\[string\\]\\*neo4jclient\\.GraphData|ProjectGraphs\\s+map\\[ProjectGraphKey\\]\\*neo4jclient\\.GraphData" pkg/graph/query pkg/api/graph --glob '*.go'` | 精确确认 GraphBrowse 三个 GraphData 方法已不再返回 Neo4j DTO | 成功，无命中 |
| 28 | `rg -n "neo4jclient\\.GraphData|neo4j\\.GraphData|neo4jclient\\.Node|neo4j\\.Node|neo4jclient\\.Edge|neo4j\\.Edge" pkg/graph/query pkg/api/graph --glob '*.go'` | 查看剩余 Neo4j graph DTO 范围 | 成功，剩余为 adapter mapping、公共响应结构和后续切片 |
| 29 | `git diff --stat && git status --short --branch` | 查看变更范围和工作区状态 | 成功 |
| 30 | `git diff -- pkg/graph/query/graph_browse.go pkg/graph/query/neo4jstore/graph_browse_adapter.go pkg/graph/query/neo4jstore/graph_data_adapter.go pkg/graph/query/memstore/graph_browse_fake.go pkg/api/graph/service.go pkg/api/graph/unified_qa.go pkg/api/graph/unified_qa_panels.go \| sed -n '1,320p'` | 审核核心代码 diff | 成功 |
| 31 | `apply_patch` | 将 query graph projection helper 移到独立文件 | 成功 |
| 32 | `gofmt -w pkg/api/graph/knowledge_graph.go pkg/api/graph/query_graph_projection.go pkg/graph/query/neo4jstore/graph_data_adapter.go pkg/graph/query/neo4jstore/knowledge_adapter.go pkg/graph/query/neo4jstore/graph_browse_adapter.go` | 格式化 helper 移动后的文件 | 成功 |
| 33 | `go test -count=1 ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel` | helper 移动后目标包测试 | 成功 |
| 34 | `rg -n "ProjectGraph\\(.*neo4jclient\\.GraphData|SubgraphByEntityIDs\\(.*neo4jclient\\.GraphData|SubgraphByNames\\(.*neo4jclient\\.GraphData|SubgraphsByEntityIDs\\s+map\\[string\\]\\*neo4jclient\\.GraphData|SubgraphsByNames\\s+map\\[string\\]\\*neo4jclient\\.GraphData|ProjectGraphs\\s+map\\[ProjectGraphKey\\]\\*neo4jclient\\.GraphData" pkg/graph/query pkg/api/graph --glob '*.go'` | helper 移动后再次确认 GraphBrowse GraphData 方法无 Neo4j DTO 残留 | 成功，无命中 |
| 35 | `go test -count=1 ./pkg/api/... ./pkg/agent/...` | 最终 API 与 agent 回归测试 | 成功 |
| 36 | `go build ./cmd/server` | 最终 server 构建验证 | 成功 |
| 37 | `git diff --check` | 最终 whitespace 检查 | 成功 |
| 38 | `git status --short --branch` | 最终工作区状态检查 | 成功 |
| 39 | `apply_patch` | 创建 `04-verification.md`、`05-delivery.md` 并补充命令记录 | 成功 |
| 40 | `git diff --check` | 文档补齐后的最终 whitespace 检查 | 成功 |
| 41 | `git status --short --branch` | 文档补齐后的工作区审计 | 成功 |
| 42 | `git diff --stat` | 文档补齐后的 diff 摘要 | 成功 |
| 43 | `git add agentic/tasks/202606241506-graph-browse-graphdata-dto-ownership pkg/api/graph/graph_browse_readmodel_test.go pkg/api/graph/knowledge_graph.go pkg/api/graph/qa_subgraph_readmodel_test.go pkg/api/graph/query_graph_projection.go pkg/api/graph/service.go pkg/api/graph/unified_qa.go pkg/api/graph/unified_qa_panels.go pkg/api/graph/unified_qa_panels_test.go pkg/graph/query/graph_browse.go pkg/graph/query/memstore/graph_browse_fake.go pkg/graph/query/memstore/graph_browse_fake_test.go pkg/graph/query/neo4jstore/graph_browse_adapter.go pkg/graph/query/neo4jstore/graph_data_adapter.go pkg/graph/query/neo4jstore/knowledge_adapter.go && git diff --cached --stat && git status --short --branch` | 暂存本轮变更并复核 staged 范围 | 成功 |
| 44 | `apply_patch` | 补充最终检查和暂存命令记录 | 成功 |
