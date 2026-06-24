# Commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '1,240p' /home/quboliu/.agents/skills/improve-codebase-architecture/SKILL.md` | 读取架构优化 skill 规则 | 成功 |
| 2 | `sed -n '1,240p' /home/quboliu/.agents/skills/improve-codebase-architecture/LANGUAGE.md` | 读取 Module / Interface / Seam / Adapter 术语规则 | 成功 |
| 3 | `git status --short --branch` | 确认工作区与分支状态 | 成功，`main` 与 `origin/main` 同步 |
| 4 | `git log -6 --oneline --decorate` | 确认最近重构切片提交 | 成功 |
| 5 | `sed -n '1,170p' pkg/graph/neo4j/code_display_projection.go` | 查看 Neo4j CodeDisplay budget/projection DTO | 成功 |
| 6 | `sed -n '170,360p' pkg/graph/neo4j/code_display_projection.go` | 查看 Neo4j projection 读取入口 | 成功 |
| 7 | `sed -n '1,80p' pkg/graph/query/code_display.go && sed -n '1,70p' pkg/graph/query/neo4jstore/code_display_adapter.go && sed -n '1,70p' pkg/graph/query/memstore/code_display_fake.go` | 查看 CodeDisplay query seam、adapter 和 fake 当前状态 | 成功 |
| 8 | `sed -n '1,150p' pkg/api/graph/code_graph.go && sed -n '1,140p' pkg/api/graph/code_graph_builder.go` | 查看 API service 与 builder 的 projection 使用 | 成功 |
| 9 | `sed -n '260,360p' pkg/api/graph/code_graph_builder.go && sed -n '360,420p' pkg/api/graph/code_graph_builder.go` | 查看 selection reason、dependency 和 diagnostics 使用 | 成功 |
| 10 | `rg -n "CodeDisplayProjection|CodeDisplayBudget|SelectedRoles|Omitted|Budget|Signature\\(|DisplayDegree|MainEntities|SupportingSymbols|ExternalSymbols|Packages|Relationships" pkg/api/graph pkg/graph/query pkg/graph/neo4j/code_display_projection.go --glob '*.go'` | 搜索 CodeDisplay projection/budget 使用面 | 成功 |
| 11 | `sed -n '1,80p' pkg/graph/query/knowledge.go` | 查看 query GraphNode/GraphEdge DTO | 成功 |
| 12 | `sed -n '540,580p' pkg/api/graph/code_graph_test.go` | 查看 code graph 测试尾部 | 成功 |
| 13 | `date +%Y%m%d%H%M` | 生成 task id 时间前缀 | 成功，输出 `202606241541` |
| 14 | `mkdir -p agentic/tasks/202606241541-code-display-dto-ownership` | 创建任务文档目录 | 成功 |
| 15 | `apply_patch` | 创建 `01-requirements.md`、`02-current-state.md`、`03-design.md`、`commands.md` | 成功 |
| 16 | `rg -n "type RelEdge|type Node struct" pkg/graph/neo4j --glob '*.go'` | 确认 Neo4j node 与 rel edge 字段名 | 成功 |
| 17 | `sed -n '630,680p' pkg/graph/neo4j/client.go` | 查看 Neo4j Node DTO | 成功 |
| 18 | `sed -n '1,70p' pkg/api/graph/dto.go` | 查看 API GraphNode DTO | 成功 |
| 19 | `sed -n '1,55p' pkg/graph/neo4j/symbols.go` | 查看 Neo4j RelEdge DTO | 成功 |
| 20 | `sed -n '1,120p' pkg/graph/query/neo4jstore/graph_data_adapter.go` | 参考 Neo4j Node/Edge 到 query DTO 映射风格 | 成功 |
| 21 | `rg -n "SrcID|DstID|RelType|csneo4j|neo4j\\.|PackageDependency|CodeDisplayProjection|CodeProjectionCount|CodeDisplayBudget|DefaultCodeDisplayBudget" pkg/api/graph/code_graph_builder.go pkg/api/graph/code_graph.go pkg/api/graph/code_graph_test.go pkg/graph/query/memstore/code_display_fake* pkg/graph/query/neo4jstore/code_display_adapter.go pkg/graph/query/code_display.go` | 定位 CodeDisplay DTO 旧引用 | 成功 |
| 22 | `apply_patch` | 新增 query CodeDisplay DTO，修改 adapter/fake/API service/builder 生产代码 | 成功 |
| 23 | `sed -n '120,170p' pkg/api/graph/code_graph_builder.go && sed -n '610,660p' pkg/api/graph/code_graph_builder.go` | 查看 builder 中 relation edge 使用点 | 成功 |
| 24 | `apply_patch` | 修改 builder relation edge helper 并临时补 query node 转换 helper | 成功 |
| 25 | `perl -0pi -e ... pkg/api/graph/code_graph_test.go pkg/graph/query/memstore/code_display_fake_test.go` | 机械替换测试夹具中的 CodeDisplay Neo4j DTO 为 query DTO | 成功 |
| 26 | `rg -n "SrcID|DstID|RelType|neo4j\\.|query\\." pkg/api/graph/code_graph_test.go pkg/graph/query/memstore/code_display_fake_test.go pkg/graph/query/memstore/code_display_fake.go pkg/api/graph/code_graph_builder.go pkg/api/graph/code_graph.go` | 检查机械替换后的剩余旧字段和 import | 成功，发现 GraphEdge 字段名和测试 import alias 需要手工修正 |
| 27 | `sed -n '1,40p' pkg/api/graph/code_graph_test.go && sed -n '105,155p' pkg/api/graph/code_graph_test.go && sed -n '480,515p' pkg/api/graph/code_graph_test.go` | 查看 code graph 测试局部 diff | 成功 |
| 28 | `sed -n '1,45p' pkg/graph/query/memstore/code_display_fake_test.go` | 查看 memstore fake 测试 import 和 fixture | 成功 |
| 29 | `apply_patch` | 修正测试 import alias 与 GraphEdge literal 字段名 | 成功 |
| 30 | `rg -n "neo4j|neo4jclient|SrcID|DstID|RelType|csneo4j" pkg/api/graph/code_graph.go pkg/api/graph/code_graph_builder.go pkg/api/graph/code_graph_test.go pkg/graph/query/code_display.go pkg/graph/query/memstore/code_display_fake.go pkg/graph/query/memstore/code_display_fake_test.go --glob '*.go'` | 检查 CodeDisplay 调用层旧 DTO 残留 | 成功，仅剩非 DTO 的 response 字段名和注释语境 |
| 31 | `sed -n '1,230p' pkg/graph/query/neo4jstore/code_display_adapter.go` | 审查 adapter 映射实现 | 成功 |
| 32 | `sed -n '1,65p' pkg/api/graph/code_graph_builder.go && sed -n '620,655p' pkg/api/graph/code_graph_builder.go` | 审查 builder 入参与 edge helper | 成功 |
| 33 | `apply_patch` | 新增 `code_display_adapter_test.go` 字段保持测试 | 成功 |
| 34 | `gofmt -w pkg/graph/query/code_display.go pkg/graph/query/neo4jstore/code_display_adapter.go pkg/graph/query/neo4jstore/code_display_adapter_test.go pkg/graph/query/memstore/code_display_fake.go pkg/graph/query/memstore/code_display_fake_test.go pkg/api/graph/code_graph.go pkg/api/graph/code_graph_builder.go pkg/api/graph/code_graph_test.go pkg/api/graph/service.go` | 格式化 Go 文件 | 成功 |
| 35 | `rg -n "neo4jclient\\.(CodeDisplayProjection|CodeDisplayBudget|CodeProjectionCount|PackageDependency|RelEdge)|neo4j\\.(CodeDisplayProjection|CodeDisplayBudget|CodeProjectionCount|PackageDependency|RelEdge)|csneo4j|DefaultCodeDisplayBudget\\(\\)" pkg/graph/query pkg/api/graph --glob '*.go'` | 检查 CodeDisplay Neo4j DTO 是否只留在 adapter 层 | 成功，CodeDisplay 旧 DTO 只剩 adapter 映射/测试；另发现 Map GeoJSON 仍有 Neo4j symbol/rel 类型，属后续范围 |
| 36 | `rg -n "pkg/graph/neo4j|neo4jclient|neo4j\\." pkg/graph/query/code_display.go pkg/graph/query/memstore/code_display_fake.go pkg/graph/query/memstore/code_display_fake_test.go pkg/api/graph/code_graph.go pkg/api/graph/code_graph_builder.go pkg/api/graph/code_graph_test.go --glob '*.go'` | 检查 CodeDisplay 调用层是否仍 import Neo4j | 符合预期，无匹配；`rg` 返回 1 |
| 37 | `git diff -- pkg/graph/query/code_display.go pkg/graph/query/neo4jstore/code_display_adapter.go pkg/graph/query/neo4jstore/code_display_adapter_test.go pkg/graph/query/memstore/code_display_fake.go pkg/api/graph/code_graph.go pkg/api/graph/code_graph_builder.go pkg/api/graph/service.go` | 审查核心代码 diff | 成功 |
| 38 | `go test -count=1 ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel` | 运行目标测试 | 失败，原因是重复定义 `graphNodesFromQuery` / `graphNodeFromQuery` |
| 39 | `sed -n '1,80p' pkg/api/graph/query_graph_projection.go && sed -n '748,795p' pkg/api/graph/service.go` | 定位已有 query graph projection helper 和重复定义 | 成功 |
| 40 | `apply_patch` | 删除 `service.go` 中重复的 query node 转换 helper | 成功 |
| 41 | `gofmt -w pkg/api/graph/service.go && go test -count=1 ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel` | 格式化并重跑目标测试 | 成功 |
| 42 | `go test -count=1 ./pkg/api/... ./pkg/agent/...` | 运行较宽 API/agent 回归测试 | 成功 |
| 43 | `go build ./cmd/server` | 构建 server | 成功 |
| 44 | `git diff --check` | 检查 whitespace error | 成功 |
| 45 | `rg -n "pkg/graph/neo4j|neo4jclient|neo4j\\." pkg/graph/query/code_display.go pkg/graph/query/memstore/code_display_fake.go pkg/graph/query/memstore/code_display_fake_test.go pkg/api/graph/code_graph.go pkg/api/graph/code_graph_builder.go pkg/api/graph/code_graph_test.go --glob '*.go'` | 验证 CodeDisplay 调用层无 Neo4j DTO 依赖 | 符合预期，无匹配；`rg` 返回 1 |
| 46 | `rg -n "CodeDisplayProjection|CodeDisplayBudget|CodeProjectionCount|PackageDependency|ReadCodeDisplayProjection\\(" pkg/graph/query pkg/api/graph --glob '*.go'` | 验证 CodeDisplay DTO 使用面 | 成功，调用层使用 query DTO，Neo4j DTO 只在 adapter 映射/测试内 |
| 47 | `git status --short && git diff --stat` | 查看当前工作区文件列表与 diff 规模 | 成功 |
| 48 | `apply_patch` | 创建 `04-verification.md`、`05-delivery.md` 并补充 commands 记录 | 成功 |
