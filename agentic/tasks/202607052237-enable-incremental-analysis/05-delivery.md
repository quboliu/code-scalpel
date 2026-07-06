# 05 交付总结

- **task-id**：202607052237-enable-incremental-analysis
- **闭环状态**：代码修复与指定验证已闭环；未 commit / push。

## 变更说明

1. `internal/models/project.go`
   - `Project` 增加 `LatestSuccessfulRunID` 与 `LatestSuccessfulCompletedAt`，对齐 `projects.latest_successful_run_id` / `projects.latest_successful_completed_at`。
2. `internal/migrate/registry.go`
   - 在 `AllMigrations` 末尾追加 `0129_project_latest_run_id_column` 与 `0130_project_latest_completed_at_column`，通过单语句 `ALTER TABLE ... ADD COLUMN IF NOT EXISTS ...` 补齐 CAS 所需列。
3. `pkg/worker/incremental_executor.go`
   - 在 `AnalyzeWithFingerprint` 已取得项目锁后、创建新 run 前，删除同 `job_id` 的旧 `analysis_runs`，让 job 重试创建 run 幂等。
4. `pkg/worker/incremental_executor_test.go`
   - 同步补充 sqlmock 对 retry cleanup SQL 的期望，覆盖 Skip、Full、写图失败和插入失败路径。

## 风险与回滚

- 风险：新增删除语句只按 `job_id` 删除，并位于项目锁内、`Create(run)` 前；作用面限定在当前重试 job 的旧 run 行。
- 回滚：回退本次四个代码文件改动；数据库列为 `ADD COLUMN IF NOT EXISTS`，紧急情况下可保留无害列，或按 DBA 流程手动 drop。
- 灰度/监控：恢复服务后重点观察 `analysis_runs` 创建失败是否还出现 23505，以及增量成功 run 后 `projects.latest_successful_*` 是否单调更新。

## 验证结论

指定命令全部通过：

- `GOCACHE=/tmp/codex-gocache go build ./...`
- `GOCACHE=/tmp/codex-gocache go vet ./internal/models ./internal/migrate ./pkg/worker`
- `GOCACHE=/tmp/codex-gocache go test ./internal/migrate/... ./pkg/worker/ -count=1`

本轮遵守用户约束：未 commit、未 push、未触碰 Docker 或运行中服务。
