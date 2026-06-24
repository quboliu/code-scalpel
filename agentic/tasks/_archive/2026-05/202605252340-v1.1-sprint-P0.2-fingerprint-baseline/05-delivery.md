# 05-交付总结：P0.2 fingerprint baseline

> task-id：202605252340-v1.1-sprint-P0.2-fingerprint-baseline
> 状态：✅ **W1 阶段闭环**
> 完成时间：2026-05-25 23:55
> main HEAD：`b257be9`

---

## 完成项

| 项 | 状态 |
|---|---|
| 01-requirements.md | ✅ |
| 02-current-state.md | ✅ |
| 03-design.md | ✅ |
| 04-verification.md（实际验证 + 选优结论）| ✅ |
| 05-delivery.md（本文档）| ✅ |
| commands.md | ✅ |
| 主仓 commit task 文档 | ✅ (`a945b96`) |
| 双 worktree 创建（spark + gpt55h）| ✅（已 cleanup）|
| 双 codex 派 background | ✅ |
| Claude 同步跑 DSN keepalive | ✅ (`870253d`) |
| 选优 + 合 main | ✅ (`b257be9`) |
| 全局 gate（build/test/vet）| ✅ |
| W1 P0.2 闭环 | ✅ |

---

## 关键交付

### 实际选优结论

**选 P0.2 GPT-5.5 High 那份**：
- 用 typed const enum（AnalysisRunUpdateDecision / AnalysisRunGraphWriteStatus）代替 raw string
- GORM foreignKey 关联 Project / Job
- 全 6 个新文件都有 _test.go（含 model + config + worker 共 6 个 test）
- **实测 ADR 与 SQL schema 差异**：发现 ADR 描述的 `status` / `last_seen_at` 列在 migration SQL 不存在；改按 SQL 真实字段实施

Spark 那份功能等价但用 raw string，没 GORM 关联，model + config 无单测。

### 实际改动文件（11 个，全部新建）

- `internal/models/analysis_run.go` + `_test.go`
- `internal/models/project_file_fingerprint.go` + `_test.go`
- `internal/config/config.go`（+ `_test.go` new）：加 IncrementalEnabled
- `pkg/worker/lock.go` + `_test.go`：acquireProjectLock + releaseProjectLock + startLockHeartbeat
- `pkg/worker/fingerprint.go` + `_test.go`：SHA256 + LOAD + decideUpdate
- `pkg/worker/incremental.go` + `_test.go`：saveFingerprintsLoadPatch 含 GUARD + last_seen_at < started_at

### 技术决策回顾

1. **选 GPT-5.5 High**：typed const enum + foreignKey + 全 test + 实测 ADR/SQL 差异
2. **DSN keepalive 单独提早 commit**：与 P0.2 GORM model 解耦；Claude 端先 commit (`870253d`)，GPT-5.5 High 的 config.go 改动只加 IncrementalEnabled，与 DSN keepalive 不冲突
3. **不接 Worker.executeJob 主流程**：严守 W1 范围，executeJob 接入留 W2
4. **feature flag 默认 false**：不影响 v1.0 现有行为

---

## 闭环结论

W1 P0.2 设计阶段 + 实施阶段（双 codex A/B + Claude 选优 + 合 main）全部完成，全局 gate 通过。

**未在本 sub-task 范围（推 W2）**：
- ⏳ 接 Worker.executeJob 主流程 + feature flag 灰度（**W2 主任务**）
- ⏳ migration up 在测试环境跑 + 真 PG schema apply 验证
- ⏳ heartbeat 真 60s ticker 跑 → metric 上仪表盘

---

## Git 路径

| commit | 内容 |
|---|---|
| `b257be9` | W1 P0.2 主交付：GORM models + lock/heartbeat + savePatch + flag |
| `870253d` | DSN keepalive + 扫描报告骨架（与 P0.1 同步任务）|
| `6177c8b` | .gitignore worker 路径限定（让 pkg/worker/*.go 不再被 ignore）|
| `a945b96` | sub-task 设计文档 |
