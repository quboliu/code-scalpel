# 命令记录：M7 地图级确定性布局 P1

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '1,260p' docs/adr/0021-deterministic-map-layout.md` | 阅读 M7 ADR 目标架构、边分类与三高要求 | 成功 |
| 2 | `sed -n '1,260p' agentic/tasks/202606111611-m7-map-layout/03-design.md` | 阅读 P1 执行单 | 成功 |
| 3 | `sed -n '1,220p' agentic/tasks/202606110846-m7-layout-recon/05-delivery.md` | 阅读现状取证结论 | 成功 |
| 4 | `rg -n "InsightsPrebuilder|GraphWriteLimiter|EnsureIndexes|writeBatches|analysis_version|layout_|community" pkg internal -S` | 搜索 worker、Neo4j、指标接缝 | 成功 |
| 5 | `ls agentic/tasks/202606111611-m7-map-layout` | 确认任务文档现状 | 成功 |
| 6 | `sed -n '1,260p' pkg/graph/neo4j/client.go` | 阅读 Neo4j client 与索引入口 | 成功 |
| 7 | `sed -n '1,980p' pkg/graph/neo4j/writer.go` | 阅读批量写入、增量写入与 label/rel 映射 | 成功 |
| 8 | `sed -n '1,420p' pkg/worker/worker.go` | 阅读 worker 成功触发链路 | 成功 |
| 9 | `sed -n '1,220p' pkg/coordination/graph_write_limiter.go` | 阅读 PG advisory lock 模式 | 成功 |
| 10 | `rg -n "GraphInsight|graph_insight|InsightsPrebuilder|Prebuild|completed_at|analysis_version|version" internal pkg -S` | 搜索 insight 版本与预构建实现 | 成功 |
| 11 | `sed -n '1,260p' internal/models/job.go` | 阅读 job completed_at 字段 | 成功 |
| 12 | `sed -n '1,260p' pkg/queue/postgres_queue.go` | 阅读 MarkSuccess 与 GetJob | 成功 |
| 13 | `sed -n '1,180p' internal/models/graph_insight_snapshot.go` | 阅读 insight snapshot 键模式 | 成功 |
| 14 | `rg -n "AutoMigrate|GraphInsightSnapshot|models\\." internal/bootstrap internal/database cmd pkg -S` | 搜索 GORM AutoMigrate 入口 | 成功 |
| 15 | `rg --files pkg/graph/neo4j pkg/worker pkg/metrics | sort` | 查看目标包文件结构 | 成功 |
| 16 | `sed -n '1,220p' pkg/graph/neo4j/analysis.go` | 阅读图分析查询类型 | 成功 |
| 17 | `sed -n '1,220p' pkg/graph/neo4j/snapshot.go` | 阅读 Neo4j snapshot 版本实现 | 成功 |
| 18 | `sed -n '1,160p' pkg/graph/neo4j/validate_ir.go` | 阅读 IR 写入校验边界 | 成功 |
| 19 | `rg -n "func nodeTypeToLabel|func edgeTypeToRelType|NodeType_NODE_TYPE|EdgeType_EDGE_TYPE" pkg/graph/neo4j pkg/ircontract proto -S` | 搜索节点/边词表映射 | 成功 |
| 20 | `sed -n '1,140p' pkg/metrics/metrics.go` | 阅读 metrics 定义风格 | 成功 |
| 21 | `sed -n '240,330p' pkg/metrics/metrics.go` | 阅读 graph metrics 区块 | 成功 |
| 22 | `sed -n '1080,1188p' pkg/graph/neo4j/writer.go` | 阅读 nodeTypeToLabel/edgeTypeToRelType | 成功 |
| 23 | `sed -n '330,420p' cmd/server/main.go` | 阅读 server Neo4j AutoMigrate 调用 | 成功 |
| 24 | `rg -n "worker\\.Config|InsightsPrebuilder|InsightsBuild|GraphWriteLimiter|NewGraphWriteLimiter|worker.New" cmd internal pkg -S` | 搜索 worker 配置注入点 | 成功 |
| 25 | `rg -n "func \\(w \\*Worker\\) executeJob|graphWriteLimiter|CreateSnapshot|WriteIRIncremental" pkg/worker -S` | 搜索 worker 写图与 snapshot 路径 | 成功 |
| 26 | `sed -n '1,220p' pkg/worker/incremental_executor.go` | 阅读增量执行器写图路径 | 成功 |
| 27 | `sed -n '420,760p' pkg/worker/worker.go` | 阅读 executeJobLegacy 与成功流程 | 成功 |
| 28 | `sed -n '1,240p' cmd/worker/main.go` | 阅读 worker main 依赖注入 | 成功 |
| 29 | `gofmt -w pkg/graph/layout/types.go pkg/graph/layout/louvain.go pkg/graph/layout/layout_test.go` | 格式化新增布局库 | 成功 |
| 30 | `GOCACHE=/tmp/go-build-cache-m7 go test ./pkg/graph/layout` | 布局库单测 | 成功 |
| 31 | `gofmt -w pkg/graph/neo4j/layout.go pkg/graph/neo4j/client.go pkg/metrics/metrics.go pkg/worker/worker.go cmd/worker/main.go` | 格式化 Neo4j、metrics、worker 改动 | 首次因 `layout.go` raw string 内反引号语法错误失败；修正后成功 |
| 32 | `GOCACHE=/tmp/go-build-cache-m7 go test ./pkg/graph/layout ./pkg/graph/neo4j ./pkg/worker ./pkg/metrics` | 局部编译与单测 | 首次因 `layout.go` 语法错误失败；修正后成功 |
| 33 | `GOCACHE=/tmp/go-build-cache-m7 go test ./pkg/graph/layout -bench='Benchmark(Compute|Louvain)Synthetic1e(3|4|5)$' -benchtime=1x -run '^$'` | 布局库基准测试初跑 | 失败/中止：旧 Louvain 每节点重算 community key，1e5 档位卡住；已停止并优化 |
| 34 | `pkill -f "go test ./pkg/graph/layout -bench"` | 停止卡住的基准进程 | 成功 |
| 35 | `ps -eo pid,ppid,cmd \| rg 'go test\|pkg/graph/layout\|layout.test'` | 确认基准进程是否仍存在 | 成功；未见残留 layout test 进程 |
| 36 | `gofmt -w pkg/graph/layout/louvain.go` | 格式化 Louvain 热点优化 | 成功 |
| 37 | `GOCACHE=/tmp/go-build-cache-m7 go test ./pkg/graph/layout -bench='Benchmark(Compute|Louvain)Synthetic1e(3|4|5)$' -benchtime=1x -run '^$'` | 布局库基准测试复跑 | 成功；1e5 Compute 约 588ms，Louvain 约 342ms |
| 38 | `GOCACHE=/tmp/go-build-cache-m7 go build ./...` | 全量构建验证 | 成功 |
| 39 | `GOCACHE=/tmp/go-build-cache-m7 go test ./...` | 全量测试验证 | 成功 |
| 40 | `rg -n "GraphLayout|LayoutPrecomputer|ComputeProjectLayout|WriteLayout|DetectCommunities|BenchmarkComputeSynthetic|idx_entity_project_community" cmd pkg agentic/tasks/202606111611-m7-map-layout -S` | 汇总关键改动位置 | 成功 |
| 41 | `apply_patch` | 新增/更新任务文档、布局库、Neo4j 适配、worker 接缝、metrics、报告 | 成功 |
| 42 | `sed -n '1,220p' /tmp/m7-p1-report.md` | 检查完整报告内容 | 成功 |
| 43 | `sed -n '1,220p' agentic/tasks/202606111611-m7-map-layout/05-delivery.md` | 检查交付文档内容 | 成功 |
| 44 | `sed -n '1,260p' agentic/tasks/202606111611-m7-map-layout/04-verification.md` | 检查验证文档内容 | 成功 |
| 45 | `ps -eo pid,ppid,cmd \| rg 'go test\|go build\|layout.test'` | 确认无残留验证进程 | 成功；输出仅匹配本次 `ps`/`rg` 命令自身 |
