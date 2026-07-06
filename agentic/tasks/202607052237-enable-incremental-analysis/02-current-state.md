# 02 现状分析

- **task-id**：202607052237-enable-incremental-analysis

- `internal/config/config.go:203` `IncrementalEnabled env:"CS_INCREMENTAL_ENABLED" envDefault:"false"`；compose 未设该 env（全走默认 false）。
- `pkg/worker/worker.go:executeJob`：`if w.cfg.IncrementalEnabled → AnalyzeWithFingerprint 否则 executeJobLegacy`。
- 增量执行器 `AnalyzeWithFingerprint`（incremental_executor.go:25）：项目锁+heartbeat → analysis_run 状态机 → 下载/分析/校验 → 计算 fingerprint → 事务内 `decideUpdateForRun(existing,new)`：Skip（bump last_seen）/ Full（全量 pipeline + WriteIRIncremental + 存指纹）。
- `saveFingerprintsLoadPatch`（incremental.go）：CAS 守卫「拒绝空指纹覆盖既有」+ upsert + 删陈旧指纹。
- 测试：incremental_executor_test.go（skip/full/write-failure/heartbeat-LIFO）、fingerprint_test.go、incremental_test.go 全绿；config 测试原断言默认 false（本任务翻转为 true 并补 env=false 退回用例）。
- 因增量此前关闭，**现存 codeset 均无 fingerprint**——启用后首次分析必为 Full。
