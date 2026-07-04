# 设计方案

## 方案选择

采用“Postgres-backed fair job queue 增强”：

- 在 `jobs` 表增加 `queue_lane`、`available_at`、`max_attempts`、`error_class`、`worker_id`。
- artifact processor claim 时只领取 `available_at <= now()` 的 pending job。
- claim 顺序明确优先 interactive lane，再按 priority 和 created_at。
- manual rerun 使用 interactive lane；自动 dispatch 使用 batch lane。
- retry 时按指数退避 + deterministic jitter 写入下一次 `available_at`。
- terminal/耗尽重试的 job 进入 failed，不再回到 claim pool。
- profile status 映射保持真实：pending -> queued，running -> generating。

## 不采用方案

- 不立即引 Temporal：当前 DAG 浅，部署和开发模型成本过高。
- 不立即迁移 River/asynq：本轮需要止血和小步上线，库迁移单独立项更稳。
- 不只改前端文案：会掩盖队列饿死和 retry 热循环的真实根因。

## 数据结构

`jobs` 新增字段：

- `queue_lane`: `interactive` / `batch`
- `available_at`: pending job 可被领取的最早时间
- `max_attempts`: 单 job 最大尝试次数，缺省回退到 `queue.MaxAttempts`
- `error_class`: `retryable` / `terminal` / `unknown`
- `worker_id`: claim job 的 worker 标识，便于排查

## 回滚方案

- 新增列为兼容字段，旧代码可忽略。
- 回滚代码后，保留字段不影响旧 claim 逻辑。
- 若新 claim 逻辑有问题，可临时把所有 artifact job `queue_lane` 置为 `interactive` 并把 `available_at` 置为当前时间之前。

## 验证方案

- `go test ./pkg/artifact ./pkg/api/space`
- 新增单测：
  - interactive job 在 batch job 之前被 claim。
  - retry 写未来 `available_at`，未到时间不能被 claim。
  - artifact pending 映射为 queued，running 映射为 generating。

