# 04 部署与验证

- **task-id**：202607052237-enable-incremental-analysis

## 单元与构建

| 项 | 结果 |
| --- | --- |
| config 测试（DefaultTrue + EnvFalse 退回） | 绿 |
| `go build ./...` + `go vet`（models/migrate/worker） | 通过 |
| `go test ./internal/migrate ./pkg/worker ./internal/config` | 全绿（含 codex 更新的 sqlmock 期望） |
| analysis_runs 无 FK 引用（删旧 run 安全） | 确认（pg_constraint 查询空） |

## 真实工作负载验证（部署后 prometheus/go sample，两轮 — 决定性）

**先决**：迁移 0129/0130 经 server 启动的 migrate runner 应用（ledger 含两条），`projects.latest_successful_run_id` / `latest_successful_completed_at` 列已建——顺带验证 A1 迁移系统「加新迁移」工作流。

| 轮次 | update_decision | 耗时 | 图节点 | 证据 |
| --- | --- | --- | --- | --- |
| 轮1（首次，无既有指纹） | **full** / completed | 21s | 写入 | 56 指纹落库 + `latest_successful_run_id` 已写 → **Bug A（CAS）修复确认** |
| 轮2（源不变，force 绕过 API 整包去重） | **skip** / completed | **2.14s（10× 快）** | 9006 = 9006（不变） | Skip 未重写图 → 增量壁垒生效 |

两轮均干净完成、无重试撞车 → **Bug B（重试幂等）修复确认**（此前同 job 3 次重试全撞 uq_analysis_runs_job_id 而失败）。

## 关键发现（真实验证的价值）

启用即暴露 2 个被「默认关闭」掩盖的预存 bug（单测 mock/sqlite 未覆盖真实 CAS SQL 与重试路径）：CAS 引用不存在的列（42703）、job 重试撞唯一约束（23505）。已根因修复（详见 03「实施中重大发现」+ 05）。这印证测试铁律「不得用『代码能跑/单测过』替代症状级验证」。

## 部署

- server + 全部 worker（go 已验，java/rust/c/cpp/python/ts/polyglot/generation 重建应用 CAS 修复 + CS_INCREMENTAL_ENABLED=true）；
- 止血→修复→验证→全量恢复的顺序，全程无数据损坏。
