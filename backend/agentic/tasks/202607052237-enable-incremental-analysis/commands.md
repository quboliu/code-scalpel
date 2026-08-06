# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '1,220p' /home/quboliu/.agents/skills/diagnose/SKILL.md` | 读取 diagnose 技能纪律 | 成功 |
| 2 | `sed -n '1,260p' agentic/tasks/202607052237-enable-incremental-analysis/03-design.md` | 通读组长定版设计与「实施中重大发现」 | 成功 |
| 3 | `sed -n '1,240p' internal/models/project.go` / `sed -n '1,260p' internal/migrate/registry.go` / `rg -n "Create\\(run\\)|AnalyzeWithFingerprint|updateLatestSuccessfulRunCAS|execSQL" ...` | 确认目标模型、迁移链、`Create(run)` 和 CAS 位置 | 成功，确认缺列和 `Create(run)` 位置 |
| 4 | `date '+%Y%m%d%H%M'` | 确认本机任务时间上下文 | 成功，输出 `202607052250` |
| 5 | `git status --short` | 检查工作树，避免误回退他人改动 | 成功，发现既有 `03-design.md` 修改 |
| 6 | `sed -n '1,220p' agentic/tasks/202607052237-enable-incremental-analysis/04-verification.md` / `05-delivery.md` / `commands.md` | 检查闭环文档是否存在 | 失败，三个文件尚不存在 |
| 7 | `rg -n "analysis_runs|uq_analysis_runs_job_id|JobID|AnalysisRun" internal/models pkg/worker -g '*.go'` | 确认 `analysis_runs.job_id` 唯一约束和测试影响面 | 成功 |
| 8 | `rg -n "latest_successful_run_id|latest_successful_completed_at" .` | 确认 CAS 两列引用和既有文档/SQL 背景 | 成功 |
| 9 | `gofmt -w internal/models/project.go internal/migrate/registry.go pkg/worker/incremental_executor.go pkg/worker/incremental_executor_test.go` / `gofmt -w internal/migrate/registry.go` | 格式化本次 Go 改动；迁移拆分后重新格式化 registry | 成功 |
| 10 | `git diff --stat` / `git diff -- ...` / `git status --short` | 审核变更范围，确认未改 CAS SQL、未回退既有 `03-design.md` 改动 | 成功 |
| 11 | `GOCACHE=/tmp/codex-gocache go build ./...` | 构建全仓库 | 成功 |
| 12 | `GOCACHE=/tmp/codex-gocache go vet ./internal/models ./internal/migrate ./pkg/worker` | 静态检查指定包 | 成功 |
| 13 | `GOCACHE=/tmp/codex-gocache go test ./internal/migrate/... ./pkg/worker/ -count=1` | 跑指定迁移与 worker 测试 | 成功，`internal/migrate` 与 `pkg/worker` 均通过 |
| 14 | `rg -n "PreferSimpleProtocol|postgres\\.Open|gorm\\.Open|postgres.New|database" internal pkg cmd -g '*.go'` / `sed -n '1,80p' internal/database/postgres.go` | 核对生产 GORM/Postgres 连接是否明确支持多语句 `Exec` | 成功，未见生产连接启用 `PreferSimpleProtocol`，因此将迁移拆成两条单语句 |
| 15 | `GOCACHE=/tmp/codex-gocache go build ./...` / `GOCACHE=/tmp/codex-gocache go vet ./internal/models ./internal/migrate ./pkg/worker` / `GOCACHE=/tmp/codex-gocache go test ./internal/migrate/... ./pkg/worker/ -count=1` | 迁移拆分后重新执行指定验证 | 成功；测试最终输出 `internal/migrate 0.013s`、`pkg/worker 0.053s` |
