# 02 现状分析

## 当前实现

`pkg/agent/engine.go` 中的 `executeCardStrategy` 当前主线：

1. 设置 timeout context、metrics、panic recovery。
2. `SetRunning`。
3. 标记 profile card tools phase。
4. `buildSkillRuntimeVars`。
5. 内联执行 strategy steps。
6. `finalizeCardStrategyOutput`。

第 5 步仍在函数内部直接展开：

- `ctx.Err()` 时 `SetFailed(... timed out after N steps ...)` 并 emit error。
- 每个 step 先 `stepNum++`。
- `IsCancelled` 时 `SetFailed(... cancelled by user ..., stepNum-1)`。
- `expandTemplateVars` 展开 args。
- `executeToolStep` 执行 tool。
- 成功且有 output 时写入 `vars["step."+toolName]`。

## 架构摩擦

step loop 是一段完整行为契约。它的接口可以很小：输入 strategy、vars、session；输出 history / stepNum / completed。按 deletion test，如果从 `executeCardStrategy` 删除这段逻辑，复杂度不会消失，而是应该集中到 step loop Module。

当前问题：

- `executeCardStrategy` 仍然需要读完 step loop 才能看到 finalize。
- step output 如何进入后续 vars 没有独立测试。
- cancel / timeout 早停规则没有独立测试面。

## 上下游影响

- 上游：runtime vars 构建保持不变。
- 下游：`finalizeCardStrategyOutput` 仍消费 `history` / `stepNum`。
- 本任务不改变 tool 执行实现。
