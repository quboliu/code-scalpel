# Commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '1,260p' /home/quboliu/.agents/skills/improve-codebase-architecture/SKILL.md` | 读取架构优化 skill 规则 | 成功 |
| 2 | `sed -n '1,260p' /home/quboliu/.agents/skills/improve-codebase-architecture/LANGUAGE.md` | 读取 Module / Interface / Seam / Adapter 术语规则 | 成功 |
| 3 | `git status --short --branch` | 确认工作区与分支状态 | 成功，`main` 与 `origin/main` 同步 |
| 4 | `sed -n '1,240p' CONTEXT.md` | 读取项目领域词表 | 成功 |
| 5 | `sed -n '1,220p' docs/adr/0016-unified-agent-harness.md 2>/dev/null || true && sed -n '1,220p' docs/adr/0027-graph-view-variants-same-route.md` | 读取统一 Agent Harness 与 graph view ADR | 成功 |
| 6 | `rg -n "neo4jclient\\.(EntitySummary|PackageSummary|CallerInfo|ImplementorInfo|InterfaceInfo)|\\[\\]query\\.(EntitySummary|PackageSummary|CallerInfo|ImplementorInfo|InterfaceInfo)|StepCompleteData|ToolName|search_entities|list_packages|get_callers|get_callees|get_implementations|get_interfaces_of" pkg/api/graph pkg/agent pkg/graph/query pkg/graph/readmodel --glob '*.go'` | 扫描 QA typed result 与 agent tool 返回类型 | 成功，输出较长，确认 tools 已走 query DTO |
| 7 | `sed -n '1,220p' pkg/api/graph/unified_qa_panels.go && sed -n '220,380p' pkg/api/graph/unified_qa_panels.go` | 查看 QA panel accumulator 当前实现 | 成功 |
| 8 | `sed -n '1,140p' pkg/graph/query/navigation.go && sed -n '1,110p' pkg/graph/query/call_graph.go && sed -n '1,120p' pkg/graph/query/entity_relation.go` | 查看 query-owned DTO 字段 | 成功 |
| 9 | `rg -n "NavigationReader|CallGraphReader|EntityRelationReader|ListPackages|ListPackageContents|GetCallers|GetCallees|Implementations|InterfacesOf|SearchEntities" pkg/agent pkg/api/graph pkg/graph/readmodel pkg/graph/query --glob '*.go'` | 确认 agent tools 与 query reader seam | 成功 |
| 10 | `rg -n "type (EntitySummary|PackageSummary|CallerInfo|ImplementorInfo|InterfaceInfo) struct" pkg/graph/neo4j --glob '*.go' && sed -n '1,120p' pkg/graph/neo4j/types.go 2>/dev/null || true && sed -n '1,180p' pkg/graph/neo4j/client.go` | 查看 Neo4j typed DTO 与旧字段形状 | 成功 |
| 11 | `sed -n '1,220p' pkg/api/graph/unified_qa_panels_test.go && sed -n '220,430p' pkg/api/graph/unified_qa_panels_test.go` | 查看 QA panel 测试夹具 | 成功 |
| 12 | `rg -n "neo4jclient\\.|pkg/graph/neo4j|\\[\\]neo4jclient|\\[\\]query\\.(PackageSummary|CallerInfo|ImplementorInfo|InterfaceInfo)|addPackageSummaries|addCallerInfos|addImplementorInfos|addInterfaceInfos" pkg/api/graph/unified_qa_panels.go pkg/api/graph/unified_qa_panels_test.go --glob '*.go'` | 定位需要替换的 Neo4j typed result 残留 | 成功 |
| 13 | `sed -n '1,120p' pkg/agent/tools/list_packages.go && sed -n '1,115p' pkg/agent/tools/calls.go && sed -n '45,110p' pkg/agent/tools/types.go` | 取证 agent tools 返回 query reader 结果 | 成功 |
| 14 | `date +%Y%m%d%H%M` | 生成 task id 时间前缀 | 成功，输出 `202606241605` |
| 15 | `mkdir -p agentic/tasks/202606241605-qa-panel-dto-ownership` | 创建任务文档目录 | 成功 |
| 16 | `apply_patch` | 创建 `01-requirements.md`、`02-current-state.md`、`03-design.md`、`commands.md` | 成功 |
| 17 | `apply_patch` | 移除 QA panel 对 Neo4j typed result DTO 的 import/type-switch，改用 query DTO，并替换主要测试夹具 | 成功 |
| 18 | `gofmt -w pkg/api/graph/unified_qa_panels.go pkg/api/graph/unified_qa_panels_test.go` | 格式化 Go 文件 | 成功 |
| 19 | `rg -n "neo4jclient\\.\|pkg/graph/neo4j\|\\[\\]neo4jclient\|addQueryEntitySummaries\|legacy analysis reader\|FromQueryDTO" pkg/api/graph/unified_qa_panels.go pkg/api/graph/unified_qa_panels_test.go --glob '*.go'` | 检查旧 Neo4j typed result 残留 | 成功，首次仅剩 Cypher serialized map 注释命中 |
| 20 | `rg -n "\\[\\]query\\.(PackageSummary\|CallerInfo\|ImplementorInfo\|InterfaceInfo)\|case \\[\\]query\|func \\(p \\*qaPanels\\) add(PackageSummaries\|CallerInfos\|ImplementorInfos\|InterfaceInfos)" pkg/api/graph/unified_qa_panels.go pkg/api/graph/unified_qa_panels_test.go --glob '*.go'` | 确认 query DTO 分支和 helper 已存在 | 成功 |
| 21 | `apply_patch` | 中性化 Cypher serialized map 注释，并新增 `ImplementorInfo` / `InterfaceInfo` panel 分支测试 | 成功 |
| 22 | `gofmt -w pkg/api/graph/unified_qa_panels.go pkg/api/graph/unified_qa_panels_test.go` | 格式化新增测试 | 成功 |
| 23 | `go test -count=1 ./pkg/api/graph -run 'TestPanel'` | 运行 QA panel 定向测试 | 成功 |
| 24 | `rg -n "neo4jclient\\.\|pkg/graph/neo4j\|\\[\\]neo4jclient\|addQueryEntitySummaries\|legacy analysis reader\|FromQueryDTO\|case \\[\\]neo4jclient" pkg/api/graph/unified_qa_panels.go pkg/api/graph/unified_qa_panels_test.go --glob '*.go'` | 再次检查旧 Neo4j typed result 残留 | 成功，无命中（`rg` exit 1） |
| 25 | `go test -count=1 ./pkg/api/graph ./pkg/agent/... ./pkg/graph/query/... ./pkg/graph/readmodel` | 运行目标和相关 agent/readmodel 回归 | 成功 |
| 26 | `git diff -- pkg/api/graph/unified_qa_panels.go pkg/api/graph/unified_qa_panels_test.go` | 审查核心代码 diff | 成功 |
| 27 | `go test -count=1 ./pkg/api/... ./pkg/agent/...` | 运行较宽 API/agent 回归测试 | 成功 |
| 28 | `go build ./cmd/server` | 构建 server | 成功 |
| 29 | `rg -n "neo4jclient\\.\|pkg/graph/neo4j\|\\[\\]neo4jclient\|case \\[\\]neo4jclient\|addQueryEntitySummaries\|legacy analysis reader\|FromQueryDTO" pkg/api/graph/unified_qa_panels.go pkg/api/graph/unified_qa_panels_test.go --glob '*.go'` | 验证后最终检查旧 Neo4j typed result 残留 | 成功，无命中（`rg` exit 1） |
| 30 | `git diff --check` | 检查 whitespace error | 成功 |
| 31 | `git status --short && git diff --stat` | 查看工作区文件列表与 diff 规模 | 成功 |
| 32 | `apply_patch` | 创建 `04-verification.md`、`05-delivery.md` 并补充 commands 记录 | 成功 |
