# Commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '1,240p' /home/quboliu/.agents/skills/improve-codebase-architecture/SKILL.md` | 读取架构优化 skill 规则 | 成功 |
| 2 | `sed -n '1,240p' /home/quboliu/.agents/skills/improve-codebase-architecture/LANGUAGE.md` | 读取 Module / Interface / Seam / Adapter 术语规则 | 成功 |
| 3 | `git status --short --branch` | 确认工作区与分支状态 | 成功，`main` 与 `origin/main` 同步 |
| 4 | `git log -6 --oneline --decorate` | 确认最近重构切片提交 | 成功 |
| 5 | `rg -n "PackageStructure|PackageStructureData|PackageEntityNodeData|PackageInternalEdgeData|GetPackageStructure\\(" pkg/graph/query pkg/graph/neo4j pkg/api/graph --glob '*.go'` | 定位 PackageStructure DTO 泄漏点 | 成功，发现 query seam、fake、API 测试仍引用 Neo4j DTO |
| 6 | `sed -n '2778,2865p' pkg/graph/neo4j/client.go` | 确认 Neo4j PackageStructure 字段 | 成功 |
| 7 | `sed -n '340,385p' pkg/api/graph/dto.go` | 查看 PackageStructure HTTP response 字段 | 成功 |
| 8 | `sed -n '405,465p' pkg/api/graph/service.go` | 查看 service PackageStructure 映射逻辑 | 成功 |
| 9 | `sed -n '1,115p' pkg/graph/query/memstore/graph_browse_fake.go` | 查看 memstore fake 当前类型 | 成功 |
| 10 | `sed -n '45,125p' pkg/api/graph/graph_browse_readmodel_test.go` | 查看 API graph readmodel 测试夹具 | 成功 |
| 11 | `date +%Y%m%d%H%M` | 生成 task id 时间前缀 | 成功，输出 `202606241528` |
| 12 | `sed -n '1,80p' pkg/graph/query/graph_browse.go` | 查看 GraphBrowseReader 当前接口 | 成功 |
| 13 | `sed -n '1,90p' pkg/graph/query/neo4jstore/package_graph_adapter.go` | 参考上一轮 adapter 映射风格 | 成功 |
| 14 | `sed -n '1,85p' pkg/graph/query/neo4jstore/package_graph_adapter_test.go` | 参考上一轮 adapter 字段保持测试风格 | 成功 |
| 15 | `mkdir -p agentic/tasks/202606241528-graph-browse-package-structure-dto-ownership` | 创建任务文档目录 | 成功 |
| 16 | `apply_patch` | 创建 `01-requirements.md`、`02-current-state.md`、`03-design.md`、`commands.md` | 成功 |
| 17 | `apply_patch` | 新增 PackageStructure query DTO、Neo4j adapter 映射、映射测试，并更新 fake 与 API 测试夹具 | 成功 |
| 18 | `gofmt -w pkg/graph/query/graph_browse.go pkg/graph/query/neo4jstore/graph_browse_adapter.go pkg/graph/query/neo4jstore/package_structure_adapter.go pkg/graph/query/neo4jstore/package_structure_adapter_test.go pkg/graph/query/memstore/graph_browse_fake.go pkg/graph/query/memstore/graph_browse_fake_test.go pkg/api/graph/graph_browse_readmodel_test.go` | 格式化 Go 文件 | 成功 |
| 19 | `rg -n "PackageStructure\\(.*neo4jclient\\.PackageStructureData|PackageStructures\\s+map\\[string\\]\\*neo4jclient\\.PackageStructureData|neo4jclient\\.PackageEntityNodeData|neo4jclient\\.PackageInternalEdgeData" pkg/graph/query pkg/api/graph --glob '*.go'` | 检查 PackageStructure Neo4j DTO 是否只留在 adapter 层 | 成功，只剩 `neo4jstore` 映射与映射测试 |
| 20 | `rg -n "neo4jclient\\.Package(Graph|Structure)|PackageStructureData|PackageEntityNodeData|PackageInternalEdgeData|PackageGraphData" pkg/graph/query pkg/api/graph --glob '*.go'` | 检查 GraphBrowse PackageGraph/PackageStructure DTO ownership 状态 | 成功，PackageGraph/PackageStructure query-owned，Neo4j DTO 留在 adapter 映射层 |
| 21 | `git diff -- pkg/graph/query/graph_browse.go pkg/graph/query/neo4jstore/graph_browse_adapter.go pkg/graph/query/neo4jstore/package_structure_adapter.go pkg/graph/query/memstore/graph_browse_fake.go pkg/api/graph/graph_browse_readmodel_test.go` | 审查核心代码 diff | 成功 |
| 22 | `go test -count=1 ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel` | 运行目标测试 | 成功 |
| 23 | `go test -count=1 ./pkg/api/... ./pkg/agent/...` | 运行较宽 API/agent 回归测试 | 成功 |
| 24 | `go build ./cmd/server` | 构建 server | 成功 |
| 25 | `git diff --check` | 检查 whitespace error | 成功 |
| 26 | `rg -n "pkg/graph/neo4j|neo4jclient" pkg/graph/query/graph_browse.go pkg/graph/query/memstore pkg/api/graph/graph_browse_readmodel_test.go --glob '*.go'` | 宽搜索 query memstore/API 测试中剩余 Neo4j 依赖 | 成功，发现 Insight 与 CodeDisplay fake 仍有遗留，不属于本轮范围 |
| 27 | `git diff --stat` | 查看当前 diff 规模 | 成功 |
| 28 | `git status --short` | 查看当前工作区文件列表 | 成功 |
| 29 | `rg -n "pkg/graph/neo4j|neo4jclient" pkg/graph/query/graph_browse.go pkg/graph/query/memstore/graph_browse_fake.go pkg/graph/query/memstore/graph_browse_fake_test.go pkg/api/graph/graph_browse_readmodel_test.go --glob '*.go'` | 缩窄检查 GraphBrowse 相关文件是否仍依赖 Neo4j | 符合预期，无匹配；`rg` 返回 1 |
| 30 | `rg -n "PackageStructure\\(.*neo4jclient\\.PackageStructureData|PackageStructures\\s+map\\[string\\]\\*neo4jclient\\.PackageStructureData|neo4jclient\\.PackageEntityNodeData|neo4jclient\\.PackageInternalEdgeData" pkg/graph/query pkg/api/graph --glob '*.go'` | 文档补齐前再次确认 PackageStructure Neo4j DTO 留存位置 | 成功，只剩 `neo4jstore` 映射与映射测试 |
| 31 | `apply_patch` | 创建 `04-verification.md`、`05-delivery.md` 并补充 commands 记录 | 成功 |
