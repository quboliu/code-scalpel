# 04 验证

- **task-id**：202607052237-enable-incremental-analysis
- **验证范围**：增量分析路径预存 Bug A/B 修复；不触碰 Docker、运行中服务、commit 或 push。

## 实际验证

1. `GOCACHE=/tmp/codex-gocache go build ./...`
   - 结果：通过。
2. `GOCACHE=/tmp/codex-gocache go vet ./internal/models ./internal/migrate ./pkg/worker`
   - 结果：通过。
3. `GOCACHE=/tmp/codex-gocache go test ./internal/migrate/... ./pkg/worker/ -count=1`
   - 结果：通过。
   - 输出摘要：
     - `ok github.com/quboliu/code-scalpel/backend/internal/migrate 0.013s`
     - `ok github.com/quboliu/code-scalpel/backend/pkg/worker 0.053s`

## 验证结论

- Bug A：模型字段与正式迁移链已补齐，`updateLatestSuccessfulRunCAS` 所引用列有迁移来源；因生产数据库连接未显式使用 simple protocol，迁移按单语句拆成 `0129_project_latest_run_id_column` 与 `0130_project_latest_completed_at_column`；CAS SQL 未改。
- Bug B：`AnalyzeWithFingerprint` 在项目锁内、`Create(run)` 前清理同 `job_id` 的旧 `analysis_runs`，sqlmock 测试已按新增 SQL 顺序更新并通过。
- 本轮未做真实服务冒烟，因为用户明确要求绝不碰 Docker/运行中服务。
