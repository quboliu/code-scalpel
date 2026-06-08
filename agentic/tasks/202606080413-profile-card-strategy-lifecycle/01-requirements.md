# 01 需求分析

## 背景

Strategy Skill 主流程已拆成 runtime vars、step loop、output finalize 三个 Module。但 profile card 专属逻辑仍分散在多处：

- `executeCardStrategy` 的失败 defer 里判断 `projectProfileCardSkillSlug`。
- `executeCardStrategy` 启动后标记 tools phase。
- `runCardStrategySteps` 每步后标记 tools phase。
- `finalizeCardStrategyOutput` 中标记 synthesizing / persisting phase，并做 profile card markdown sanitize / validate / retry / persist。

这些规则都属于 profile card strategy lifecycle，不应由普通 strategy Module 到处知道 slug。

## 目标

- 抽出 profile card strategy lifecycle Module。
- 普通 strategy 路径调用该 Module 时为 no-op。
- profile card 专属 phase / failed / retry / persist 行为保持不变。
- 减少 `projectProfileCardSkillSlug` 在通用 strategy 代码里的散落判断。

## 非目标

- 不改 profile card markdown 校验规则。
- 不改 profile card 持久化结构。
- 不改 Project Space / Profile Job 数据结构。
- 不改 API。
- 不改前端。

## 用户故事

- 作为维护者，我希望普通 strategy step/output Module 不需要直接知道 profile card slug。
- 作为后续开发者，我希望修改 profile card 生命周期时，有一个集中入口，不会误伤普通 skill。

## 输入输出

- 输入：Engine、Skill、session id、project id、strategy output context。
- 输出：phase/job 状态更新、可能的 retry 后 report、persist 结果。

## 影响范围

- `pkg/agent/engine.go`
- `pkg/agent/strategy_steps.go`
- `pkg/agent/strategy_output.go`
- 新增 profile card lifecycle 文件与测试。

## 风险

- 如果 failed 标记时机改变，profile card job 可能无法正确落 failed。
- 如果 retry/persist 返回语义改变，可能导致 session success/failure 偏差。
- 如果普通 strategy no-op 处理错误，可能引入 nil panic。

## 验收标准

- 通用 strategy step/output Module 不再直接判断 `projectProfileCardSkillSlug`。
- profile card lifecycle 有集中 no-op / enabled 行为。
- `go test ./pkg/agent ./pkg/api/doccreation` 通过。
- 重建并重启 `server` 容器，API health 通过。
