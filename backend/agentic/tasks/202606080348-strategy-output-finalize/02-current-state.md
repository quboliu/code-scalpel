# 02 现状分析

## 当前实现位置

`pkg/agent/engine.go` 的 `executeCardStrategy` 当前做了：

1. session running / panic recovery / metrics。
2. runtime vars 构建。
3. strategy step 执行循环。
4. 输出收尾。

其中第 4 部分包括：

- 读取 session 的 `OutputFormat`。
- `artifact` 输出直接 `SetSuccess(sessionID, "", stepNum)`，并 emit `session_done`。
- report 输出先检查 `ctx.Err()`。
- profile card 进入 `Synthesizing` phase。
- 调用 `synthesizer.Synthesize`。
- profile card 做 markdown sanitize、validate、retry、persist。
- 最后 `SetSuccess(sessionID, report, stepNum)` 并 emit `session_done`。

## 架构摩擦

输出收尾是一段相对完整的行为契约。它与 step 循环通过 `history` / `stepNum` / `vars` 交接，但不应该让执行循环直接知道 artifact/report/profile-card 的所有细节。

按 deletion test，如果把这段逻辑从 `executeCardStrategy` 删除，复杂度不会消失，而是应集中到一个输出收尾 Module。这样对调用者来说接口更小：执行循环只把 step 结果交出去。

## 已知问题

- `executeCardStrategy` 仍然偏长，理解主线时必须读完 profile card 特殊分支。
- artifact/report 的分流没有独立测试，只通过较大的策略执行测试间接覆盖。
- 新增 output format 时没有明确承载点。

## 上下游影响

- 上游：strategy step 执行循环不变。
- 下游：session status、result、SSE event 语义保持不变。
- profile card failure defer 仍依赖 `finalStatus`，新 Module 需要返回正确 final status。
