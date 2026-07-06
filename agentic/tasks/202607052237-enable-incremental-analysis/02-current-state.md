# 02 现状分析

- **task-id**：202607052237-enable-incremental-analysis

- `internal/config/config.go:203` `IncrementalEnabled env:"CS_INCREMENTAL_ENABLED" envDefault:"false"`；compose 未设该 env（全走默认 false）。
- `pkg/worker/worker.go:executeJob`：`if w.cfg.IncrementalEnabled → AnalyzeWithFingerprint 否则 executeJobLegacy`。
- 增量执行器 `AnalyzeWithFingerprint`（incremental_executor.go:25）：项目锁+heartbeat → analysis_run 状态机 → 下载/分析/校验 → 计算 fingerprint → 事务内 `decideUpdateForRun(existing,new)`：Skip（bump last_seen）/ Full（全量 pipeline + WriteIRIncremental + 存指纹）。
- `saveFingerprintsLoadPatch`（incremental.go）：CAS 守卫「拒绝空指纹覆盖既有」+ upsert + 删陈旧指纹。
- 测试：incremental_executor_test.go（skip/full/write-failure/heartbeat-LIFO）、fingerprint_test.go、incremental_test.go 全绿；config 测试原断言默认 false（本任务翻转为 true 并补 env=false 退回用例）。
- 因增量此前关闭，**现存 codeset 均无 fingerprint**——启用后首次分析必为 Full。

## 增补现状：预存 bug

- `internal/models/project.go` 的 `Project` 只有基础项目信息和时间戳字段，未声明 `latest_successful_run_id` / `latest_successful_completed_at`；`internal/migrate/registry.go` 的正式迁移链停在 `0128_import_legacy_global_memory`，`0100_gorm_automigrate` 已入账后不会重新补列。
- `pkg/worker/incremental_executor.go` 的 `AnalyzeWithFingerprint` 在取得项目锁后构造 `AnalysisRun` 并直接 `Create(run)`；`internal/models/analysis_run.go` 对 `JobID` 设置 `uniqueIndex:uq_analysis_runs_job_id`，失败 job 重试会复用同一个 `job.ID`，因此会撞唯一约束。
- 既有 `pkg/worker` sqlmock 测试精确匹配 SQL 顺序，新增项目锁内删除旧 run 后需要同步补充测试期望，才能继续证明 Skip/Full/失败路径行为未漂移。
