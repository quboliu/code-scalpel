# agy 设计评审与采纳分析

## 文档信息

- Task ID: 202605221001-profile-card-generation-recovery
- 日期: 2026-05-22
- 评审对象: `01-requirements.md`、`02-current-state.md`、`03-design.md`
- 评审工具: 本机 `agy --print`

## 评审结论摘要

`agy` 认可方案 C 的总体方向：建立 Profile Card 生成协调服务、启动恢复、手动兜底和 `/tasks` 可观测入口，是解决进程重启导致任务永久卡住的正确方向。

评审指出的主要风险集中在：

- 启动恢复自动重试可能造成 LLM 惊群。
- 复用同一 job 行会覆盖历史，削弱 `/tasks` 可观测价值。
- 并发手动触发存在 TOCTOU 竞态。
- 长周期 synthesis 缺少心跳可能被误判陈旧。
- `/observability/profile-cards` 需要分页和索引。
- 单元测试必须避免异步等待导致抖动。

这些意见大部分合理，已纳入设计修订。

## 逐条分析

| 序号 | agy 意见 | 判断 | 处理 |
| --- | --- | --- | --- |
| 1 | 异步 goroutine 必须 recover，panic 时回写失败状态 | 合理 | `executeCardStrategy` 已有 recover，但新协调层也必须包 recover，并确保 profile job 失败闭环 |
| 2 | 持久化用 `context.Background()` 会丢 trace，应使用 `context.WithoutCancel` + timeout | 合理 | 设计改为 `context.WithoutCancel(parentCtx)` 再加短 timeout |
| 3 | 启动恢复自动重试会造成惊群 | 合理 | 设计改为启动恢复只标失败，不自动重试；重试由 job completed 新事件或用户手动触发 |
| 4 | 长周期 LLM 缺心跳会被误杀 | 合理 | 设计要求工具、synthesis、persist 等阶段刷新 `last_heartbeat_at` |
| 5 | 异步链路 OpenTelemetry trace 可能断裂 | 部分合理 | 仓库当前没有完整 OTel 链路；本任务不引入重型依赖，先通过结构化日志、job/session/request 关联字段闭环 |
| 6 | `/observability/profile-cards` 需要分页和索引 | 合理 | 设计增加 limit/offset、默认 limit、最大 limit 和复合索引 |
| 7 | `/tasks` 应考虑取消能力 | 合理 | 设计增加单条 cancel API，任务中心可展示中止按钮 |
| 8 | 鉴权不能只写死 owner，应复用项目写权限 | 合理 | 设计改为复用现有项目写权限判断；当前实现若只有 owner 模型，则先等价 owner |
| 9 | 并发触发存在 TOCTOU，需要事务和 `FOR UPDATE` | 合理 | 设计加入事务行锁和唯一冲突优雅处理 |
| 10 | 复用同一 job 行会丢失历史 | 合理且关键 | 设计改为每次 attempt 一条 job 记录，用部分唯一索引保证同源同语言只有一条 active job |
| 11 | 异步单测会 flaky，应支持同步 runner/mock | 合理 | 设计要求协调服务依赖 `AgentRunner`，单测使用同步 mock，不依赖 sleep |

## 已采纳的设计变更

- 启动恢复不自动重试，只做陈旧任务失败闭环。
- `project_space_profile_jobs` 从“单行覆盖重试”改为“每次 attempt 一条历史记录”。
- 增加 `dedupe_key` 和 PostgreSQL 部分唯一索引，确保同源同语言同时只有一条 active job。
- 触发逻辑使用事务和行锁，避免双击并发启动重复任务。
- `/observability/profile-cards` 增加分页、limit 上限和索引要求。
- 增加 Profile Card 取消 API 设计。
- 增加 heartbeat 阶段更新要求。
- 持久化 context 改为 `context.WithoutCancel(parentCtx)` + timeout。

## 未完全采纳的意见

### OpenTelemetry 子 Span

意见合理，但当前仓库未发现完整 OpenTelemetry 基础设施。本任务目标是修复 Profile Card 卡住和 `/tasks` 可观测，不引入全新 tracing 依赖。实施阶段会先保证结构化日志字段、数据库 job/session 关联和 `/tasks` 查询完整。若后续仓库接入 OTel，可在相同 job/session 关联点补 span。

## 后续代码评审要求

代码实施完成后，必须再次调用 `agy` 评审实际 diff。评审内容至少包括：

- 后端恢复逻辑是否真正避免重复 active job。
- `/tasks/profile-cards` 是否能定位陈旧和失败任务。
- 新增迁移是否兼容旧数据。
- 测试是否覆盖并发、陈旧、失败、取消和观测 API。

合理意见必须修正；未采纳意见必须在 `05-delivery.md` 说明原因。
