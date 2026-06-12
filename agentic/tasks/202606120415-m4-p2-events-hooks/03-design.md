# 方案设计：M4 P2 事件总线、脚本资产与 Hook

## 候选方案

### 方案 A：事件消费者直接执行 Hook

- 优点：链路短，实现少。
- 缺点：事件消费批次被脚本动作耗时和失败拖累，多实例重试与隔离差。

### 方案 B：事件消费者只分发 `hook.execute` job

- 优点：符合 ADR 0022，复用 `jobs` 重试与隔离；generation worker 可独立处理。
- 缺点：新增一个 processor 和 payload。

最终选择方案 B。

## 数据结构

- `platform_events`：`id` 自增、`type`、`payload jsonb`、`created_at`。
- `event_subscriptions`：`id`、`subscriber_id` 唯一、`last_event_id`、时间戳。消费者事务内锁订阅游标行，拉取 `(last_event_id, limit]` 事件，成功后推进游标。
- `scripts`：`id`、`owner_id NOT NULL`、`visibility private/public`、`forked_from_id`、`name`、`description`、`recipe jsonb`、`enabled`、时间戳。
- `hooks`：`id`、`owner_id`、`event_type`、`filter jsonb`、`target script|skill`、`target_id`、`enabled`、`last_triggered_at`、时间戳。
- `jobs`：新增 `hook.execute` job type。

## 接口与运行时

- `pkg/events.Publisher`：`Publish(ctx, Event) error`，实现追加日志与 `pg_notify('platform_events', type)`；发布失败记录日志但不阻断原业务路径。
- `pkg/events.Consumer`：`ClaimBatch(ctx, subscriberID, limit)` 基于 `event_subscriptions` 游标和 `FOR UPDATE SKIP LOCKED`。
- `pkg/scripts.Validator`：只允许 `rerun_artifact_track`、`refresh_lexicon`、`run_skill`、`write_memory`、`notify`，未知动作拒收。
- `pkg/scripts.Executor`：通过接口依赖执行动作；`write_memory` 依赖 P1 `pkg/memory`；`notify` 写入 `routine_runs` 同款摘要形态。
- `pkg/hooks.Dispatcher`：匹配 event_type 与 JSON filter，按单事件单 owner 上限和频率限制创建 `hook.execute` job。
- `pkg/hooks.Processor`：generation worker 认领 `hook.execute` job，按 hook owner 执行 script；skill target v1 先落 notify 工单，避免任意 agentic 执行扩面。

## 发布点

- 分析 job 成功：`pkg/worker` 在分析 run 成功后发布 `analysis.completed`。
- artifact 轨终态：`pkg/artifact` 在 run 成功/跳过/最终失败后发布 `artifact.track_finished`。
- asset publish：`pkg/assets.PublishPointer` 在发布事务内完成指针更新后发布 `asset.published`。
- routine run 结束：`pkg/routine.FinalizeRun` 回写终态后发布 `routine.run_finished`。

## 兼容性

- 所有发布器均允许 nil，默认 no-op。
- 不修改既有直连触发链。
- `hook.execute` job 使用 `language='system'`，`project_id` 从事件 payload 推导；缺失或非法时不入队并记录 warn，避免违反 `jobs.project_id` 外键非空约束。

## 风险与回滚

- 回滚：停事件消费者/Hook processor，保留新增表；发布点 no-op 可通过不注入 publisher 实现。
- 风险：Hook 过滤过宽导致 job 风暴；通过单事件单 owner hook 数上限和频率限速控制。
- 监控观察点：事件滞后量、Hook job 创建数、Hook job 成败、脚本动作失败数。本趟先保留结构化日志，指标后续补齐。

## 验证方案

- 单测覆盖并发消费、游标重放、配方校验、hook 匹配和限速、动作执行 mock。
- 全量执行 `GOCACHE=/tmp/codescalpel-gocache go build ./...`。
- 全量执行 `GOCACHE=/tmp/codescalpel-gocache go test ./...`。
