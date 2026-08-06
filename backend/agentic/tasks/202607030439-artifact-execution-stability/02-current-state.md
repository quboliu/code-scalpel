# 现状分析：Artifact 执行链路

## 当前链路

- `pkg/artifact/orchestrator.go` 在分析成功后创建四条 `artifact_runs`，并为每条 run 创建一条 `jobs` 行。
- `pkg/artifact/processor.go` 通过 `jobs` 表 claim `artifact.*` job，执行 handler 后再更新 `artifact_runs`。
- `pkg/worker/worker.go` 的普通 language worker 周期调用 `queue.RecoverStaleJobs`。
- `pkg/queue/postgres_queue.go` 的 `RecoverStaleJobs` 全表扫描 `status=processing AND locked_at < timeout`，没有 language / job_type 所有权约束。

## 已确认问题

1. `jobs` 与 `artifact_runs` 同时表达 artifact 执行状态，且由不同子系统更新，存在双所有权。
2. artifact processor 单 goroutine 同步执行 handler；一个 lexicon 卡住会造成全局 head-of-line blocking。
3. artifact handler 使用 worker 生命周期 context，无 per-job timeout。
4. artifact processor 没有 heartbeat；合法长任务会被普通 worker recovery 误判 stale。
5. 普通 worker recovery 会误处理 `artifact.*` job，造成 job/run split-brain。
6. 四个 artifact track 盲目 fan-out，profile 可能在 enrich / lexicon 前执行，依赖关系不显式。

## 影响

- 用户看到 `Profile is generating` 长时间不结束。
- generation worker 卡在单个 artifact job 时，后续项目 artifact 队列全部饿死。
- run/job 状态错位后，API 和观测结果不可信，人工定位成本高。
