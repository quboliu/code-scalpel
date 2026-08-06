# 01 需求分析

## 背景

前几刀已经把 Strategy Skill 的 runtime vars 构建与输出收尾从 `executeCardStrategy` 中抽出。现在 `executeCardStrategy` 的中段仍内联执行 strategy steps：

- 遍历 `strat.Steps`。
- 检查 timeout / cancel。
- 展开 `ArgsTemplate`。
- 调用 tool。
- 累积 `history`。
- 把成功 step 输出写回 `vars["step.<tool>"]`。

这批规则是 strategy step 执行契约，不是 session 生命周期本身。

## 目标

- 抽出 `runCardStrategySteps` Module，集中处理 Strategy step loop。
- 保持 step 执行行为不变。
- 让 `executeCardStrategy` 主线更清晰：启动 session → 构建 vars → 执行 steps → finalize output。
- 补测试覆盖 step 输出写回 vars，以及 cancelled / timeout 早停。

## 非目标

- 不改 `StrategyStep` 结构。
- 不改 tool executor 行为。
- 不改 profile card phase 语义。
- 不改输出收尾逻辑。
- 不改 API / 数据库 / 前端。

## 用户故事

- 作为维护者，我希望 step 执行规则有一个明确 Module，后续加 retry、条件 step 或并行 step 时，不继续撑大 `executeCardStrategy`。
- 作为后续 2.0 开发者，我希望通过单测直接锁住 step 输出如何进入后续模板变量。

## 输入输出

- 输入：context、session id、Skill、Strategy、runtime vars。
- 输出：`history`、`stepNum`、是否完成 step loop。

## 影响范围

- `pkg/agent/engine.go`：`executeCardStrategy` 调用新 Module。
- 新增 `pkg/agent/strategy_steps.go`。
- 新增或更新 `pkg/agent` 测试。

## 风险

- 如果 `stepNum` 返回错误，会影响 session step_count 和错误提示。
- 如果 `step.<tool>` 累积规则改变，会影响后续 step 模板展开。
- 如果 cancel / timeout 返回语义改变，会影响 session 状态。

## 验收标准

- `executeCardStrategy` 不再内联 step loop。
- 单测覆盖成功 step 输出写回 vars。
- 单测覆盖 cancel 或 timeout 早停。
- `go test ./pkg/agent ./pkg/api/doccreation` 通过。
- 重建并重启 `server` 容器，API health 通过。
