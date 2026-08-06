# 03 方案设计（已确认并落地）

## 文档信息

- Task ID：`202607121004-agent-contextmanager-deepening`
- 状态：方案 B（per-run `ContextSession`）及 Q1–Q5 已落地、验证与部署

## 共同约束

- 所有 window/reduction/summary 必须保持完整 turn group 与 tool pairing。
- 每次 provider call 前预算完整 Prompt envelope，而非使用上次响应 usage。
- usage、breaker、continuation 与 recovery 属于每次 run，不得留在 Engine singleton。
- boundary persistence 与 expected leaf 必须原子；冲突时 reload/replan，不可覆盖另一条可见轨迹。
- summary 必须服从 request context；取消后不得继续写 boundary。
- 不把内部 phase/order 暴露给 AgentLoop；Interface 就是 contract test surface。

## 方案比较

### 方案 A：纯 `Project` 函数

```go
type ContextProjector interface {
    Project(context.Context, ProjectRequest) (Projection, error)
}
```

一个入口隐藏预算和投影算法，但 AgentLoop 仍拥有 load、record、boundary persistence、breaker、事件与重试。Cutover 简单，Depth 中等；deletion test 较弱，因为 lifecycle 复杂度原本就留在 caller。

### 方案 B：每次 run 一个 `ContextSession`（推荐）

```go
type ContextManager interface {
    Open(context.Context, ConversationRef) (ContextSession, error)
}

type ContextSession interface {
    Record(context.Context, TrajectoryEntry) error
    Prepare(context.Context, PromptEnvelope) (PreparedContext, error)
}
```

Interface 由 consumer `pkg/agent` 定义，`pkg/agent/contextmanager` 提供 production Adapter，避开当前 import cycle 与五组闭包。内部 Implementation 拥有：

- strict trajectory validator 与 whole-turn grouper；
- per-run usage、provider budget、breaker 与 reactive-once 状态；
- internal `ContextPlan`、micro retention、window 与 summary；
- HistoryPort 的 load / compare-and-append / boundary journal；
- observer，将现有 SSE、metrics 与结构化日志投影出去。

Depth 最高。删除后 caller 必须重建完整 lifecycle，因此 Module 真正提供 Leverage 与 Locality。

`TrajectoryEntry` 同时承载 canonical `Message`、本次 usage 或 typed provider context-window failure；因此 reactive trigger 不需要以 `force bool` 泄漏到 Interface。`PromptEnvelope` 承载已组装的 system blocks、tools、model、output reserve 与 provider hard limit；`PreparedContext` 返回唯一可发送请求及可观测 report。

### 方案 C：公开 `Assess -> Plan -> Execute`

把 Assessment/Plan/Executor 都放进 Interface，最适合政策实验和 shadow 对账，但 caller 会重新依赖 phase ordering，Interface 接近 Implementation。灵活度最高，Depth 与 lifecycle Locality 较低。

## 推荐组合

采用方案 B，把方案 C 的可审计 `ContextPlan` 作为 Implementation 内部结构。默认 caller 只见：

```text
Open -> Record(user) -> [Prepare -> Produce -> Record(assistant/tool)]* -> Close
```

`Close` 是否需要成为显式 Interface 入口仍待后续核对；若仅用于 metrics flush，可由 run scope 的 defer/observer 内部完成，避免扩大 Interface。

## 内部依赖策略

| 依赖 | 分类 | Seam / Adapter |
| --- | --- | --- |
| turn grouping、validation、budget plan | in-process | Implementation 内部纯逻辑，无公开 port |
| ConversationStore | local-substitutable | 内部 HistoryPort；GORM production Adapter + SQLite contract Adapter |
| summarizer LLM | true external | 内部 Summarizer port；configured production Adapter + deterministic test Adapter |
| provider token count | true external / fallback | provider counter Adapter；无能力时使用同一保守 estimator |
| metrics / SSE / log | in-process observer | 内部 Observer Adapter，metric label 保持低基数 |

## 契约测试门禁

完整矩阵见 `evidence/contextmanager-contracts.md`，核心为：

1. pairing 的数量、顺序、role 与 batch completeness。
2. 损坏/缺失/重复/错序轨迹 typed error，provider 零调用。
3. 首轮 full-envelope budget、pre/mid-turn 自动压缩，以及“严格缩小后才重试”的终止契约。
4. summary success/error/empty/cancel 均保持 whole-turn。
5. production write path 的 persist/restart/replay 对等。
6. reactive 仅在 strictly smaller、valid、in-budget 后重试一次。
7. A/B session usage、breaker、metrics 完全隔离。
8. OpenAI-compatible 与 Anthropic wire Adapter 共用 pairing contract。

## 建议迁移切片

1. **契约红测**：先把 orphan、tail-boundary、cross-session、first-request、mid-turn auto compact 与 reactive no-op 锁成症状级红。
2. **pair-safe compatibility floor**：停止调用不安全 Snip/legacy Summarize；旧路径只允许 whole-turn window，作为 shadow 期间回滚底线。
3. **ContextSession shadow**：同一 snapshot 并行计算旧/新 plan，只记录低基数差异，不写双 boundary、不调用第二次 LLM。
4. **原子 trajectory cutover**：HistoryPort compare-and-append、raw canonical record、boundary journal 与 per-run state 切新 Module。
5. **轮内 cutover**：每次 provider call 前统一 Prepare，删除 proactive/reactive 两条 legacy orchestration。
6. **清理**：删除旧 manager、strategy、closure/dead helper 与弱测试；保留新 Interface contract suite。

对等门禁：旧新 plan 在完整轨迹、budget decision、provider request 与事件结果上对账；已知不安全旧行为不算对等目标，也不可作为 rollback。

## 风险、回滚、灰度与监控

- **风险**：并发 append 冲突、summary 重复、provider token count 不可用、旧 preview 历史不可逆、single-turn surface 行为偏移。
- **回滚**：只回 pair-safe compatibility floor；不恢复 Snip 或 tail-boundary 缺陷。无 schema 破坏时以 wiring flag 回切。
- **灰度**：按 surface 或稳定 hash 灰度 `ContextSession`，但所有用户先启用 send-time validator；shadow 不产生第二份持久副作用。
- **监控**：`prepare_total{trigger,action,outcome}`、`integrity_total{violation,recovery}`、`compaction_total{strategy,outcome}` 与 token projected/fixed/limit histogram；conversation ID 只进 trace/log，不进 metric label。

## 实施形状

- consumer `pkg/agent` 定义 `ContextManager` / `ContextSession` Interface、`ConversationRef`、`TrajectoryEntry`、`PromptEnvelope`、`PreparedContext` 与 typed errors。
- production `pkg/agent/contextmanager` Adapter 保有 per-run 投影、usage、failure/retry 与 expected leaf；通过内部 HistoryPort 调用 GORM Adapter。
- soft limit 默认为 `(provider context limit - output reserve) * 90%`；计数必须包含 system blocks、tool schemas、query/history、images 与结构开销。
- compaction checkpoint 追加在它所摘要的 active trajectory 之后，新投影从 checkpoint 开始；不再产生 `older -> recent -> boundary` 后又丢 recent 的顺序。
- HistoryPort append 在 transaction 内以 expected leaf CAS 推进；隔离 crash tail 时，CAS 仍对当前 raw leaf，新 branch 的 parent 指向最后完整 leaf。
- tool result 必须先 raw `Record`，然后才在 Prompt projection/SSE Adapter 减量；不再在落库前把 preview 当真值。

## 决策记录

### Q1：Seam 是否拥有轨迹 lifecycle？

- **已选择 A**：`ContextSession` 拥有加载、raw record、每次 provider call 前投影与 boundary CAS。
- 未采用 B：只做 `[]Message -> []Message` 投影会把 store、落库、breaker 与重试继续留在 AgentLoop，无法解决 production tail-boundary、cross-session state 和重复 orchestration。

### Q2：损坏或未完成轨迹如何恢复？

- **已选择 A**：隔离不完整尾 turn、保留 raw rows 与诊断，从最后完整 turn 继续；中段链损坏则 fail-closed。
- 不采用 B：任意尾部中断都冻结整个 Conversation，会把可安全识别的 crash tail 变成人工修复阻塞。
- 硬约束：不伪造 `tool_result`，不自动重跑 tool，不删除 raw audit rows；隔离只影响 provider Prompt 投影。

### Q3：哪些 tool result 允许做有损 Prompt 投影？

- **已选择 A**：只有 Tool registry 明确标记 `refetchable` 的成功 result 可按年龄减量；raw store 永远保存完整值，unknown/write/error result 保持完整。
- 不采用 B：成功不代表可重建，write result 与外部状态可能不可重复取得。
- 不采用 C：完全禁止 micro reduction 会让长只读工具循环过早进入 summary，损失可安全取得的 token Leverage。
- 投影减量必须保留 `tool_use`/`tool_result` 结构、ID、错误状态与“已减量，可重新查询”标记，只改变成功 result 的内容载荷。

### Q4（经用户质疑与 Codex HEAD 取证后重开）：自动压缩与最终报错的次序？

原问题从“安全投影仍超限”直接跳到 `ErrBudgetExhausted`，遗漏了 summary compaction 这个主路，推荐已撤回。对照的官方 Codex `main` HEAD 为 `9e552e9d15ba52bed7077d5357f3e18e330f8f38`：

- 默认 auto-compact limit 不超过 model context window 的 90%；
- 新 user turn 前会 pre-turn 自动压缩，tool continuation 需要 follow-up 时会 mid-turn 自动压缩并 `continue` 同一 ReAct loop；
- compaction 安装 replacement-history checkpoint，raw rollout 仍保留；
- local compaction 自身超窗时会删最旧 item 及其 call/output 配对后重试；只剩一项仍超限才报错。

但不盲抄三点：Codex pre-turn 还没把 incoming query/context diff 纳入预测；regular sampling 真超窗会结束当前 turn，不同轮压缩重试；release 正规化会合成 `aborted` output 或移除 orphan。这些都弱于本项目已确认的 full-envelope、raw 完整和 fail-closed 契约。完整对照见 `evidence/codex-compaction-test-audit.md`。

- **A. 自动压缩优先，typed error 最终兜底（推荐）**：`Prepare` 以完整 Prompt envelope 做预检；达 soft limit 时对完整 turn 做一次 summary compaction、CAS 落 checkpoint 后重新投影。只有结果 pairing-valid、严格缩小且 in-budget 才继续。provider 仍报 context-window 误差时，同一 run 内允许一次 forced compact + retry；无进展、压缩失败或仍超 hard limit 才返回 typed `ErrBudgetExhausted`。
- B. 只做预防性自动压缩；provider 估算误差超窗时当前 turn 直接失败，不做同 run recovery。
- C. 不做完整 envelope 预检；先发 regular Prompt，只在 provider 报超窗后 reactive compact。

- **已选择 A**：用户同意自动压缩优先、同 run 一次 recovery、typed error 最终兜底。

### Q5：旧 preview 历史如何处理？

- **已采用保守兼容**：旧 preview 无法从现有 row 逆向恢复，原样保留为可诊断的历史限制；不自动重跑 tool、不把预览伪装成 raw。从 cutover 起先落 raw result，preview 只属 Prompt/SSE 投影。
