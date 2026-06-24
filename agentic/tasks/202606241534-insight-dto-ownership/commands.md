# Commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '1,240p' /home/quboliu/.agents/skills/improve-codebase-architecture/SKILL.md` | 读取架构优化 skill 规则 | 成功 |
| 2 | `sed -n '1,240p' /home/quboliu/.agents/skills/improve-codebase-architecture/LANGUAGE.md` | 读取 Module / Interface / Seam / Adapter 术语规则 | 成功 |
| 3 | `git status --short --branch` | 确认工作区与分支状态 | 成功，`main` 与 `origin/main` 同步 |
| 4 | `git log -6 --oneline --decorate` | 确认最近重构切片提交 | 成功 |
| 5 | `rg -n "CodeDisplay|CodeDisplayProjection|ReadCodeDisplayProjection|GraphInsights|InsightDrilldown|InsightSelector|ProjectInsights\\(|InsightDrilldown\\(" pkg/graph/query pkg/api/graph pkg/graph/neo4j --glob '*.go'` | 对比 Insight 与 CodeDisplay DTO 泄漏面 | 成功，Insight 更适合下一轮独立切片 |
| 6 | `ls pkg/graph/query && find pkg/graph/query -maxdepth 2 -type f | sort` | 查看 query seam 文件布局 | 成功 |
| 7 | `sed -n '1,120p' pkg/graph/query/code_display.go && sed -n '1,120p' pkg/graph/query/insight.go` | 查看 CodeDisplay 与 Insight interface | 成功 |
| 8 | `sed -n '1,120p' pkg/graph/query/neo4jstore/code_display_adapter.go && sed -n '1,120p' pkg/graph/query/neo4jstore/insight_adapter.go` | 查看 Neo4j adapter 当前透传实现 | 成功 |
| 9 | `sed -n '1,90p' pkg/graph/query/memstore/code_display_fake.go && sed -n '1,90p' pkg/graph/query/memstore/insight_fake.go` | 查看 memstore fake 当前类型 | 成功 |
| 10 | `sed -n '682,765p' pkg/graph/neo4j/client.go && sed -n '764,850p' pkg/graph/neo4j/client.go` | 确认 Neo4j insight DTO 字段与查询入口 | 成功 |
| 11 | `sed -n '70,150p' pkg/api/graph/dto.go` | 查看 HTTP insight response 字段 | 成功 |
| 12 | `sed -n '1040,1090p' pkg/api/graph/service.go && sed -n '569,610p' pkg/api/graph/service.go` | 查看 service insight 和 drilldown 映射路径 | 成功 |
| 13 | `sed -n '1,130p' pkg/api/graph/insights_readmodel_test.go` | 查看 API insight readmodel 测试夹具 | 成功 |
| 14 | `sed -n '1,90p' pkg/graph/query/memstore/insight_fake_test.go` | 查看 memstore insight fake 测试夹具 | 成功 |
| 15 | `sed -n '176,206p' pkg/api/graph/handler.go` | 查看 drilldown handler selector 构造 | 成功 |
| 16 | `rg -n "func mapHotspotItems|func mapCallPairs|func mapCycles|func mapDrilldownLinks|neo4j\\.InsightSelector|neo4jclient\\.InsightSelector|GraphInsights|InsightDrilldown" pkg/api/graph/service.go pkg/api/graph/handler.go pkg/graph/query pkg/api/graph/insights_readmodel_test.go --glob '*.go'` | 定位 API/service/query 仍依赖 Neo4j insight DTO 的位置 | 成功 |
| 17 | `sed -n '1097,1145p' pkg/api/graph/service.go && sed -n '1333,1355p' pkg/api/graph/service.go` | 查看 insight response 映射函数 | 成功 |
| 18 | `rg -n "neo4j\\." pkg/api/graph/handler.go pkg/api/graph/service.go --glob '*.go'` | 确认 handler 的 Neo4j import 仅用于 InsightSelector | 成功 |
| 19 | `rg -n "InsightSelector|GraphInsights|HotspotItem|CallPairItem|CycleItem|DrilldownLink|InsightDrilldown" pkg/graph/query pkg/api/graph/insights_readmodel_test.go pkg/graph/query/memstore/insight_fake_test.go --glob '*.go'` | 定位 insight DTO 使用面 | 成功 |
| 20 | `date +%Y%m%d%H%M` | 生成 task id 时间前缀 | 成功，输出 `202606241534` |
| 21 | `mkdir -p agentic/tasks/202606241534-insight-dto-ownership` | 创建任务文档目录 | 成功 |
| 22 | `apply_patch` | 创建 `01-requirements.md`、`02-current-state.md`、`03-design.md`、`commands.md` | 成功 |
| 23 | `apply_patch` | 新增 Insight query DTO、Neo4j adapter 映射、映射测试，并更新 handler/service/fake/测试夹具 | 成功 |
| 24 | `gofmt -w pkg/graph/query/insight.go pkg/graph/query/neo4jstore/insight_adapter.go pkg/graph/query/neo4jstore/insight_adapter_test.go pkg/graph/query/memstore/insight_fake.go pkg/graph/query/memstore/insight_fake_test.go pkg/api/graph/handler.go pkg/api/graph/service.go pkg/api/graph/insights_readmodel_test.go` | 格式化 Go 文件 | 成功 |
| 25 | `rg -n "neo4jclient\\.(GraphInsights|GraphInsightsSummary|HotspotItem|CallPairItem|CycleItem|InsightSelector|InsightDrilldown|DrilldownLink)|neo4j\\.InsightSelector|neo4j\\.(HotspotItem|CallPairItem|CycleItem|DrilldownLink)" pkg/graph/query pkg/api/graph --glob '*.go'` | 检查 Insight Neo4j DTO 是否只留在 adapter 层 | 成功，只剩 `neo4jstore` 映射与映射测试 |
| 26 | `rg -n "pkg/graph/neo4j|neo4jclient|neo4j\\." pkg/graph/query/insight.go pkg/graph/query/memstore/insight_fake.go pkg/graph/query/memstore/insight_fake_test.go pkg/api/graph/insights_readmodel_test.go pkg/api/graph/handler.go --glob '*.go'` | 检查 Insight interface、fake、API insight 测试和 handler 是否仍依赖 Neo4j | 符合预期，无匹配；`rg` 返回 1 |
| 27 | `git diff -- pkg/graph/query/insight.go pkg/graph/query/neo4jstore/insight_adapter.go pkg/graph/query/neo4jstore/insight_adapter_test.go pkg/graph/query/memstore/insight_fake.go pkg/api/graph/service.go pkg/api/graph/handler.go pkg/api/graph/insights_readmodel_test.go` | 审查核心代码 diff | 成功 |
| 28 | `go test -count=1 ./pkg/api/graph ./pkg/graph/query/... ./pkg/graph/readmodel` | 运行目标测试 | 成功 |
| 29 | `go test -count=1 ./pkg/api/... ./pkg/agent/...` | 运行较宽 API/agent 回归测试 | 成功 |
| 30 | `go build ./cmd/server` | 构建 server | 成功 |
| 31 | `git diff --check` | 检查 whitespace error | 成功 |
| 32 | `rg -n "neo4jclient\\.(GraphInsights|GraphInsightsSummary|HotspotItem|CallPairItem|CycleItem|InsightSelector|InsightDrilldown|DrilldownLink)|neo4j\\.InsightSelector|neo4j\\.(HotspotItem|CallPairItem|CycleItem|DrilldownLink)" pkg/graph/query pkg/api/graph --glob '*.go'` | 文档补齐前再次确认 Insight Neo4j DTO 留存位置 | 成功，只剩 `neo4jstore` 映射与映射测试 |
| 33 | `rg -n "pkg/graph/neo4j|neo4jclient|neo4j\\." pkg/graph/query/insight.go pkg/graph/query/memstore/insight_fake.go pkg/graph/query/memstore/insight_fake_test.go pkg/api/graph/insights_readmodel_test.go pkg/api/graph/handler.go --glob '*.go'` | 文档补齐前再次确认调用层无 Neo4j insight DTO 依赖 | 符合预期，无匹配；`rg` 返回 1 |
| 34 | `rg -n "CodeDisplayProjection|CodeDisplayBudget|ReadCodeDisplayProjection\\(" pkg/graph/query pkg/api/graph --glob '*.go'` | 确认后续 CodeDisplay DTO ownership 遗留面 | 成功，CodeDisplay projection/budget 仍需后续处理 |
| 35 | `git status --short && git diff --stat` | 查看当前工作区文件列表与 diff 规模 | 成功 |
| 36 | `apply_patch` | 创建 `04-verification.md`、`05-delivery.md` 并补充 commands 记录 | 成功 |
