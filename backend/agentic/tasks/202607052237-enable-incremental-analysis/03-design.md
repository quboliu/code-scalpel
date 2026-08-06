# 03 方案设计（P 级）

- **task-id**：202607052237-enable-incremental-analysis

## 变更点

1. `internal/config/config.go`：`IncrementalEnabled` envDefault `false → true` + 注释说明退回方式；
2. `internal/config/config_test.go`：`TestWorkerIncrementalEnabledDefaultFalse` → `DefaultTrue`（断言新默认），补 `EnvFalse` 退回用例；
3. `deployments/docker-compose.yml`：8 个 worker 服务显式加 `CS_INCREMENTAL_ENABLED=true`（部署可见）。

## 候选对比

| 决策 | 选定 | 理由 |
| --- | --- | --- |
| 只 compose 启用 vs 翻 config 默认 | 翻 config 默认 + compose 显式 | GOAL.md 定增量为产品默认方向；config 默认 true 让所有部署一致，compose 显式增可见性 |
| 本期做 PARTIAL | 否 | v1.2 重活，Skip/Full 已交付壁垒第一档 |

## 风险/回滚/灰度/监控

- **风险**：fingerprint 误判 Skip 漏更新图。缓解：CAS 空指纹守卫 + 完整单测 + **真实两轮验证**；首轮必 Full。
- **回滚**：`CS_INCREMENTAL_ENABLED=false`（compose 或 env）一键回全量重建；代码 revert 单 commit。
- **灰度**：单机无灰度；可先在单个 worker 语言启用观察（本期全启，因执行器成熟且有退回开关）。
- **监控**：`analysis_runs.update_decision`（skip/full 分布）、分析耗时；图节点/边计数在 Skip 轮应不变。

## 验证方案

1. `go test ./internal/config ./pkg/worker`；
2. 部署 8 worker（CS_INCREMENTAL_ENABLED=true）；
3. 真实 codeset（prometheus/go sample）两轮重分析：
   - 轮1 → `SELECT update_decision, ... FROM analysis_runs` 应含 full + 指纹表有行；
   - 轮2（源不变）→ update_decision=skip + 耗时骤降 + Neo4j 该 project 节点/边计数不变（图未被 Skip 破坏）。

---

## 实施中重大发现（2026-07-06）：启用揭出 2 个预存 bug

真实工作负载验证（prometheus/go 首轮分析）**失败**，暴露增量路径两个被「默认关闭」掩盖的 bug（单测用 mock/sqlite 未覆盖真实 CAS SQL 与 job 重试路径）：

- **Bug A（schema/query 不符）**：`incremental_executor.go:327 updateLatestSuccessfulRunCAS` 对 `projects` 表 CAS 更新 `latest_successful_run_id` + `latest_successful_completed_at`，但**这两列在 Project 模型未声明、DB 中不存在**（42703）。CAS 逻辑本身正确（单调更新防旧 run 覆盖新），只缺列。
- **Bug B（重试不幂等）**：`analysis_runs.job_id` 有 `uniqueIndex uq_analysis_runs_job_id`；`AnalyzeWithFingerprint` 无条件 `Create(run)`，job 重试（attempt 2/3）时撞唯一约束（23505）→ 重试必败、耗尽。

### 修复设计（组长诊断，codex 实施，组长 review）

**Bug A**：
1. `internal/models/project.go` Project 加 `LatestSuccessfulRunID *uuid.UUID gorm:"column:latest_successful_run_id;type:uuid"` + `LatestSuccessfulCompletedAt *time.Time gorm:"column:latest_successful_completed_at"`；
2. **新增迁移** `internal/migrate/registry.go` 末尾 `0129_project_latest_successful_run`：`ALTER TABLE projects ADD COLUMN IF NOT EXISTS latest_successful_run_id uuid; ADD COLUMN IF NOT EXISTS latest_successful_completed_at timestamptz`（因 0100 AutoMigrate 已在 ledger 不重跑，加列必须走新编号迁移——契约优先纪律）。

**Bug B**：`AnalyzeWithFingerprint` 在 `Create(run)` 之前（项目锁内、串行安全）删除该 job_id 的既有 run：`w.db.WithContext(ctx).Where("job_id = ?", job.ID).Delete(&models.AnalysisRun{})`——重试时清掉上一次失败尝试的 run 行，使 create 幂等。加注释说明原因。

### 止血

发现即停 go worker（go job 转 pending 不失败）；blast radius 仅 go worker（语言 worker 仍 P0-2 旧二进制+无 env，默认 false 走 legacy 未受影响）。修复+验证通过后再恢复。
