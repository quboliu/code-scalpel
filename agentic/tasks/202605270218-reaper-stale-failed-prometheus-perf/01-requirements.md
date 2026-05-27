# 01 需求分析

## 背景

部署 prometheus（v3.11.3，1826 个 .go 文件，6.4 MB zip）作为 Go 默认样例项目后，job 卡在 `status=processing` 状态超过 1.5 小时不退出，UI 永远看不到结果。期间另外两个样例（spring-core / tokio）已经分析完成。

## 现象层证据

| 项 | 取值 |
| --- | --- |
| job.attempts | 3（已达 MaxAttempts=3） |
| job.locked_at | 04:11:43（约 1.5 小时前最后一次心跳） |
| job.started_at | 04:07:42 |
| job.error_message | NULL |
| worker container OOMKilled | false |
| worker container ExitCode | 0（gracefully 退出，不是 crash） |
| worker container RestartCount | 4 |
| dmesg / journalctl OOM 记录 | 无 |

worker 在 PG 中"卡 processing"的真实原因不是 prometheus 跑不动，而是 reaper 把它当 limbo job 漏掉了。

## 根因分析

每次 prometheus 分析过程中，因为当天我们做了多次 `docker compose --build` 重建（修 Java treesitter / Go GOWORK / pgx keepalives 等问题），worker 被 SIGTERM gracefully 退出，job 的 `attempts` 被累加。3 次后 reaper 的过滤条件命中失败：

```go
// pkg/queue/postgres_queue.go RecoverStaleJobs（旧版本）
.Where("status = ?", models.JobStatusProcessing).
.Where("locked_at < ?", staleTime).
.Where("attempts < ?", MaxAttempts)   // ←这里把 attempts=3 直接 skip
```

worker 端的 `Dequeue` 又只 pick `status='pending'`，所以 `attempts=3 + status='processing'` 的 job 既不会被重置回 pending 让 worker 重新接，也不会被标 failed 让 UI 显示终态——永远烂在 limbo。

## 目标

1. **修复 reaper 漏洞**：lock 超时 + attempts 已耗尽时，把 job 标 `failed` 而不是留 limbo
2. **拿真实数据回答 prometheus 是否能完成端到端分析**：让 prometheus job 在不被打断的前提下跑一次完整 SSA + callgraph + dataflow，记录耗时 / 内存 / 阶段分解
3. **如果 prometheus 真跑不动**：基于实测证据决策（性能优化 / 资源扩容 / 算法调整），禁止用"换小项目"逃避

## 非目标

- 不动 `MaxAttempts=3` 这个值（独立于 reaper 漏洞）
- 不优化未被实测证据指明的 hot path（避免投机）
- 不重写 Go analyzer（v1.2 sprint 已 code-complete，性能调优属于 v1.3 follow-up）

## 输入输出

- 输入：现状中的 reaper bug + 单条 stuck job（id=1c8decab）+ prometheus 样例（embedded zip 6.4 MB）
- 输出：
  - reaper 修复 commit
  - prometheus 端到端跑通的实测数据（耗时 / 内存峰值 / 阶段耗时）
  - 04-verification.md 报告

## 影响范围

| 模块 | 影响 |
| --- | --- |
| `pkg/queue/postgres_queue.go` | `RecoverStaleJobs` 签名从 `(int, error)` 改为 `(int, int, error)` |
| `pkg/worker/worker.go` | `runRecoveryLoop` 调用方更新 |
| 4 个 worker container 镜像 | 同源 `code-scalpel-worker:latest`，需重建 |
| 已 stuck 的 prometheus job | 重置 `attempts=0`，让 worker 重新 pick |

## 约束

- 必须并行修 reaper bug + 拿 prometheus 实测数据
- 验证不能用 mock / smaller sample 替代——必须用真实 prometheus
- 验证证据级别：症状层（PG 状态 / 容器资源 / 完整日志），不能用"代码编译通过"代替

## 风险

- prometheus 仍可能跑不完（OOM / 真超时）——这是验证目标本身，不是风险
- 修 reaper 时如果误把"正在心跳的 active job"标 failed（违反 LockTimeout=10min 边界）：通过保留 `locked_at < staleTime` 条件防御

## 验收

- ✅ reaper 修复后 attempts=3 + stale processing 的 job 会被标 failed（带 error_message）
- ✅ 重新 build worker image 并 recreate 全部 4 个 worker 容器，构建通过
- ✅ prometheus job 重置 attempts=0 后，worker 重新 pick 并跑到 terminal 状态（success 或 failed，二选一，不允许再卡 limbo）
- ✅ 04-verification.md 落盘 prometheus 实测数据
