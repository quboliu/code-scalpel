# 02 现状分析

## 文档信息

- Task ID：`202607121004-agent-contextmanager-deepening`
- 日期：2026-07-12
- 证据等级：源码、现有测试、任务内最小运行程序、真实 `ConversationStore` SQLite 回放

## 当前调用链

```text
agent_runtime_builder
  -> 单例 Engine / AgentLoop
  -> ConversationStore + 静态 contextmanager.Budget + Compactor 闭包

runNativeLoop
  -> beginConversationMemory
     -> LoadHistory
     -> MessagesAfterCompactBoundary
     -> maybeCompact（canonical summary）
     -> WindowToBudget（canonical whole-turn window）
  -> append current user
  -> 每轮 ContextWindowManager.ShouldCompact/RunCompact（legacy strategy chain）
  -> legacy ContextManager.CheckBudget
  -> provider Produce
  -> prompt_too_long 时再次 RunCompact
  -> append assistant / tool_result
```

同一 native loop 同时消费三套上下文 Interface：

| Module | 状态 scope | 主要责任 | 当前问题 |
| --- | --- | --- | --- |
| `pkg/agent/contextmanager` | 静态 Budget + 纯函数 | 跨轮 window、summary、boundary helper | 与 store/lifecycle 分离，provider budget 静态，boundary production 顺序错误 |
| `ContextWindowManager` | Engine singleton | 轮内 trigger、四个 strategy、breaker | usage/provider/failure 跨 session 串扰；strategy 可切散工具配对 |
| legacy `ContextManager` | Engine singleton | synthesis reduction、累计 token budget | synthesis 路径无 production caller；所谓 per-session budget 实际读取 Engine 累计值 |

## 运行证据

### 1. Snip 制造 orphan

```text
snip uses=[failed ok] results=[ok] orphan_tool_use=[failed]
```

`SnipStrategy` 删除 error/empty `tool_result` 却保留对应 assistant `tool_use`。现有 `TestSnipStrategy` 明确期待 5 条变 4 条，因此 accepted ADR 0016 的硬约束与 legacy 绿测可同时通过。

### 2. compact boundary production 顺序丢 recent

真实 `ConversationStore` 证据：

```text
persisted=5 resumed=1; kept recent groups disappeared after the tail boundary
```

`Compactor` 只总结 older groups，返回 `[boundary] + recent` 给当前内存；`maybeCompact` 却在当前 leaf，也就是 existing recent 之后追加 boundary。持久树成为 `older -> recent -> boundary`。下轮从最后 boundary 截取 suffix 时，只剩 boundary，recent 既未进摘要也不再回放。现有 store 测试手工写成相反的 `boundary -> recent`，没有经过 production write path。

### 3. Engine singleton 状态跨 session 串扰

```text
effective_window_before_first_provider_response=180000
effective_window_after_first_provider_response=108000
session_a_action=blocking
session_b_before_own_call_action=blocking
session_b_after_session_a_failures_action=circuit_breaker
```

实际 128k provider 在首个响应前仍按默认 200k window 计算。`TokenTracker`、`ContextWindowManager` 与 failure counter 都挂在共享 AgentLoop；Session B 没有自己的 model call，仍继承 Session A 的 usage 与 breaker。`AGENT_TOKEN_BUDGET` 和 session token metrics 也读取同一累计 totals。

### 4. 另外三条已复现契约缺口

```text
legacy_summarize uses=[second] results=[first second] orphan_results=[first]
canonical_row_conversion uses=[stored] results=[] orphan_uses=[stored]
reactive_noop err_nil=true result_nil=true messages_unchanged=true
first_request action=0 estimated_tokens=2500 effective_window=100
```

- legacy summary 按最后四条 message 切分，不按完整 turn group。
- `ToLLMMessages` 静默跳过损坏行，没有 error 通道，可能只丢 pairing 一侧。
- reactive compact 只检查 `err == nil`，无进展也发成功事件并重试相同 prompt。
- 首轮 manager 不接收当前 request，只读取上次 provider usage；无法预算 system prompt、tools、query、images。

## 结构性问题

### P0：轨迹完整性没有唯一 owner

canonical Module 只保护理想 fixture；legacy strategy、store decode、production boundary journal 和 provider send path 没有共用同一 pairing contract。任何一条路径都可制造 provider 会拒绝或错误理解的轨迹。

### P0：runtime state scope 错误

Router 将一个 Engine 注入 Cody、Ask、QA、Draw、Routine 等 surface，入口又异步启动多个 session。Engine singleton 上的 last usage、last provider、累计 token 和 breaker 因此不是 per-session state。

### P0：持久轨迹操作无原子性

`ConversationStore.AppendMessage` 的读 leaf、insert message、更新 leaf 是三次独立操作，没有 transaction 或 expected-leaf CAS。同一 Conversation 并发两轮会竞争可见 tip；并发 compaction 也可能总结同一快照并互相覆盖。

### P1：预算事实分叉

默认存在 155k canonical threshold、153k live auto threshold、171k blocking threshold 和可选累计 TokenBudget，另有三套 estimator。首次 provider call、完整 prompt envelope 与 provider/model 选择没有共同事实源。

### P1：失败与取消语义分叉

store load 失败会静默退化为 single-turn；canonical summary error 走 per-conversation soft fallback；legacy summary 吞 error；live breaker 会停止共享 loop。`maybeCompact` 还使用 `context.Background()`，session cancel/timeout 后 summary 仍可能继续并落 boundary。

### P1：文档化能力未接线

`auto_compact_enabled`、`micro_compact_enabled`、pre/post compact hooks 与 `CompactableTools` 白名单没有控制 production behavior。`PrefixStable`、`UsagePercent`、`MessageTokenEstimator`、`ToLLMMessages` production conversion 均属零 caller 或 dead wiring。

## 真实 Adapter 与 deletion test

- streaming / batch `roundProducer` 是两个真实 Adapter，必须保留。
- Conversation persistence 只有一个 GORM Implementation；测试 SQLite 属 local-substitutable dependency，不应把 store port 暴露给 caller。
- Summarizer 是 true external dependency，应作为 contextmanager 内部 port，production 与 deterministic test Adapter 坐在内部 Seam。
- 四个 `CompactStrategy` 是政策变体，不是基础设施 Adapter；把它们公开只会降低 Depth。

可直接删除且不会把复杂度推回 caller：dead `toLLMFn`、`PrefixStable`、`UsagePercent`、`MessageTokenEstimator`、未消费的 warning action、未使用的 synthesis `ContextMgr`。

必须先由新 Module 承接再删除：`ContextWindowManager`、Snip/legacy Summarize、legacy `ContextManager.CheckBudget`、五组 closure wiring。Micro/Truncate 的有用行为只能留作内部 policy，并接受同一完整轨迹契约。

## 当前结论

这不是“修 Snip”即可闭环的问题。删除三套 manager 后，复杂度会回流到 AgentLoop，除非 canonical contextmanager 同时拥有每次 run 的加载、原始轨迹记录、完整 request 预算、whole-turn 投影、boundary journal、reactive recovery、breaker 与可观测性。
