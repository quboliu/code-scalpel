# 02 现状分析

## 当前实现

profile card 相关代码目前分布在：

- `pkg/agent/engine.go`
  - `executeCardStrategy` 失败 defer 中调用 `markProjectProfileCardFailed`。
  - session running 后调用 `markProjectProfileCardPhase(... tools)`。
- `pkg/agent/strategy_steps.go`
  - 每个 step 执行后，如果 skill slug 是 `project_profile_card`，继续 heartbeat tools phase。
- `pkg/agent/strategy_output.go`
  - synthesis 前标记 `synthesizing`。
  - synthesis 后 sanitize / validate。
  - validation failed 后 retry synthesis。
  - retry 后再次 validate。
  - persist 前标记 `persisting`。
  - persist 失败时写 session failed 与 error event。
- `pkg/agent/space_profile.go`
  - profile card slug、sanitize、validate、retry prompt、persist、failed、phase heartbeat 的底层函数。

## 架构摩擦

`strategy_steps.go` 和 `strategy_output.go` 是通用 strategy Module，但它们现在直接知道 profile card slug。按 deletion test，删除这些 slug 判断后，复杂度不会消失，而是应该集中到一个 profile card lifecycle Module；普通 strategy 只需要调用 no-op lifecycle。

当前问题：

- profile card phase / retry / persist 规则分散。
- 通用 strategy Module 和 profile card 特例耦合。
- 后续调整 profile card lifecycle 时需要跨文件改多处。

## 上下游影响

- 上游：`executeCardStrategy` 已知道当前 deck，可创建 lifecycle。
- 中游：step loop / output finalize 只需要调用 lifecycle。
- 下游：`space_profile.go` 的底层持久化与校验函数保持不变。
