# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '1,260p' docs/adr/0020-artifact-pipeline-and-lexicon.md` | 阅读 ADR 0020 方案与三高要求 | 成功 |
| 2 | `sed -n '1,260p' agentic/tasks/202606111610-m2-artifact-lexicon/03-design.md` | 阅读 P1/P2 执行单 | 成功 |
| 3 | `rg --files internal pkg cmd` | 初步定位后端包、模型、worker、metrics 文件 | 成功 |
| 4 | `rg -n "InsightsPrebuilder | generation | JobType | Register | Handle | AutoMigrate | Prometheus | Histogram | Counter | worker" pkg internal cmd` | 搜索 worker、generation、指标与迁移接入点 | 成功 |
| 5 | `mkdir -p pkg/artifact pkg/lexicon/prompts` | 创建新增包目录 | 成功 |
| 6 | `gofmt -w internal/models/artifact_run.go internal/models/lexicon_term.go internal/models/job.go cmd/server/main.go cmd/worker/main.go pkg/worker/worker.go pkg/metrics/metrics.go pkg/graph/neo4j/client.go pkg/artifact/*.go pkg/lexicon/*.go` | 格式化新增实现代码 | 成功 |
| 7 | `GOCACHE=/tmp/cs-gocache go build ./...` | 全量构建预检 | 成功 |
| 8 | `gofmt -w pkg/artifact/orchestrator_test.go pkg/lexicon/engine_test.go && GOCACHE=/tmp/cs-gocache go test ./pkg/artifact ./pkg/lexicon` | 新增包定向测试 | 失败：测试误用 `gorm.io/driver/sqlite`，仓库 go.sum 未含该 driver |
| 9 | `gofmt -w pkg/artifact/orchestrator_test.go pkg/lexicon/engine_test.go && GOCACHE=/tmp/cs-gocache go test ./pkg/artifact ./pkg/lexicon` | 切换到仓库惯用 `github.com/glebarez/sqlite` 后重跑定向测试 | 失败：AutoMigrate 顺关联建 `users`，sqlite 不支持模型中的 PostgreSQL `gen_random_uuid()` 默认值 |
| 10 | `gofmt -w pkg/lexicon/engine_test.go && GOCACHE=/tmp/cs-gocache go test ./pkg/artifact ./pkg/lexicon` | 改为最小 DDL 后重跑定向测试 | 失败：`pkg/lexicon/engine_test.go` 遗留未使用 `time` 导入；`pkg/artifact` 已通过 |
| 11 | `gofmt -w pkg/lexicon/engine_test.go && GOCACHE=/tmp/cs-gocache go test ./pkg/artifact ./pkg/lexicon` | 清理未使用导入后重跑定向测试 | 成功 |
| 12 | `GOCACHE=/tmp/cs-gocache go build ./...` | 用户要求的全量构建验证 | 成功 |
| 13 | `GOCACHE=/tmp/cs-gocache go test ./...` | 用户要求的全量测试验证 | 成功 |
| 14 | `rg --files pkg/artifact pkg/lexicon internal/models cmd/worker.go cmd/server.go` | 自查文件清单 | 失败：路径写错，`cmd/worker.go` 与 `cmd/server.go` 不存在 |
| 15 | `rg -n "t\\.Skip | Skip\\(" pkg/artifact pkg/lexicon` | 检查新增测试未使用 skip | 成功：无命中 |
| 16 | `rg -n "ArtifactRun | LexiconTerm | JobTypeArtifact | ArtifactDispatcher | ArtifactTrack | track_duration | ListEmbeddingCandidates | writeBatches | NewEngine" internal pkg cmd` | 自查关键接线与三高落点 | 成功 |
| 17 | `rg --files pkg/artifact pkg/lexicon internal/models cmd/worker cmd/server pkg/worker pkg/metrics pkg/graph/neo4j \| sort` | 正确路径生成文件清单 | 成功 |
| 18 | `test -e /tmp/m2-p1-report.md` | 写报告前检查目标文件是否已存在 | 失败：文件不存在，后续新建 |
