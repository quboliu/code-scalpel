# 需求分析：M4 P2 事件总线、脚本资产与 Hook

## 背景

ADR 0022 将记忆、脚本资产、事件触发补为 M4 沉淀机制的核心底座。P1 已交付 `pkg/memory`，P2 需要落地事件总线、脚本资产、Hook 分发和最小 REST API，为后续流水线结论写记忆与 Hook UI 做准备。

## 目标

- 新增 `pkg/events`：持久 `platform_events` 日志、`pg_notify` 唤醒、`event_subscriptions` 游标消费，支持多实例 `SKIP LOCKED` 抢占、可重放、不重不漏。
- 新增四个首批事件类型：`analysis.completed`、`artifact.track_finished`、`asset.published`、`routine.run_finished`。
- 在分析成功、artifact 轨终态、资产发布、routine run 结束处新增事件发布，不改既有直连触发链。
- 新增 scripts 资产表，遵循 ADR 0019 三件套：`owner_id NOT NULL`、`visibility` 二元、`forked_from_id`；运行时只允许白名单动作配方 JSON。
- 新增 hooks 表与分发器：匹配事件后以 hook owner 身份创建 `hook.execute` job，由 generation worker 执行。
- 新增 scripts 与 hooks 最小 REST API，owner 鉴权复用 `pkg/assets` scope 口径。
- 补齐单测：游标并发消费、重放、配方校验、hook 匹配/限速、动作执行 mock。

## 非目标

- 不实现任意代码脚本执行。
- 不收敛或移除既有直连触发链。
- 不新增前端 UI。
- 不跑 git / docker。

## 用户故事

- 作为平台用户，我可以保存一个白名单动作脚本，并通过 Hook 让指定事件自动触发它。
- 作为平台运维，我可以重放事件订阅游标，验证 Hook 消费没有丢事件。
- 作为工程团队，我可以在多实例 worker 下并发消费事件，避免重复分发同一订阅批次。

## 输入输出

- 输入：平台事件、scripts 配方 JSON、hooks 过滤条件。
- 输出：`platform_events` 追加日志、`hook.execute` jobs、脚本动作执行结果或 `routine_runs` 工单摘要。

## 影响范围

- 数据模型：新增 `PlatformEvent`、`EventSubscription`、`Script`、`Hook`，扩展 `JobType`。
- 后端包：新增 `pkg/events`、`pkg/scripts`、`pkg/hooks`、对应 API。
- 接线：`pkg/worker`、`pkg/artifact`、`pkg/assets`、`pkg/routine`、`cmd/server`、`cmd/worker`。

## 约束与风险

- P 级数据结构变更，必须 fail-closed 校验脚本动作和 Hook target。
- `jobs.project_id` 与 `jobs.language` 为 NOT NULL，`hook.execute` job 需要提供可用占位或从事件 payload 推导项目。
- Hook 风暴必须有限制：单事件单 owner hook 数上限 + 频率限速。
- 不能以 build/test 代替端到端症状验证；本趟无 live 栈，只做单测与全量 build/test。

## 验收

- `go build ./...` 通过。
- `go test ./...` 通过，禁止 `t.Skip`。
- `/tmp/m4-p2-report.md` 写明实现、验证、三高自查表与未覆盖项。
