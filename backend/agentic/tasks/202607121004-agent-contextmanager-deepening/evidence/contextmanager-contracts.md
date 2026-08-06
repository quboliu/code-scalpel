# contextmanager 契约与运行证据

## 范围与结论

本记录只读产品源码、运行现有 targeted tests，并在任务 `evidence/` 内运行无副作用的最小程序；没有修改产品 Go 文件。

结论：accepted ADR 0016 的「windowing/压缩绝不可切散 `tool_use` 与 `tool_result`」尚未成为全路径契约。canonical `pkg/agent/contextmanager` 的理想 fixture 测试为绿，但 live round 仍调用 legacy strategy；后者与 canonical row conversion 均可运行产生 orphan。另外，预算与 breaker 状态属于 Engine 单例，会跨会话污染。

## 实际调用链

1. `pkg/api/agent_runtime_builder.go:111-146` 注入 canonical history window、Compactor 与 boundary replay。
2. `pkg/agent/loop.go:480-553` 在每个请求开始时读取 history，依次执行 boundary slicing、canonical summary、canonical window，再把当前 user message 追加进 live messages。
3. `pkg/agent/loop.go:326-375` 又为每个 AgentLoop 建立 legacy `ContextWindowManager`，strategy 顺序为 `MicroCompactStrategy -> SnipStrategy -> TruncateStrategy -> SummarizeStrategy`。
4. `pkg/agent/round.go:252-281` 在每个 live round 发送前使用 legacy manager；`round.go:331-343` 的 `prompt_too_long` recovery 也调用它。因此 canonical Module 并非唯一不变量所有者。

## 运行证据

### 1. Snip 确定产生 orphan

```text
snip uses=[failed ok] results=[ok] orphan_tool_use=[failed]
```

`pkg/agent/compact.go:25-48` 只删除 error/empty `tool_result`，不删对应 `tool_use`。`pkg/agent/compact_test.go:9-36` 还明确期待输出保留第二个 assistant `tool_use`，因此该缺陷被固化为绿。

### 2. 另两条 orphan 路径

```text
legacy_summarize uses=[second] results=[first second] orphan_uses=[] orphan_results=[first]
canonical_row_conversion uses=[stored] results=[] orphan_uses=[stored] orphan_results=[]
```

- `pkg/agent/compact.go:117-170` 以「最后 4 条 message」分割摘要与 recent，不以完整 turn/tool group 分割。一条合法的「user -> use1 -> result1 -> use2 -> result2 -> final」轨迹会把 `use1` 压成文本，却把结构化 `result1` 留在 recent。
- `pkg/agent/contextmanager/contextmanager.go:220-241` 对损坏存储行执行 `continue`，无 error 通道。损坏行若恰好是 pairing 一侧，转换后就是 orphan。现有 `TestToLLMMessages_SkipsCorruptRows` 同样把静默丢行固化为绿。
- `pkg/api/agent_llm_adapter.go:158-204` 没有发送前 trajectory validation；orphan use 会直接变成 assistant `tool_calls`，却没有后续 tool message。

### 3. 跨会话状态污染

```text
session_a_action=3
session_b_before_own_call_action=3
session_b_after_session_a_failures_action=4
```

`3` 是 `CompactBlocking`，`4` 是 `CompactCircuitBreaker`。`pkg/agent/loop.go:337-375` 只为 Engine 建立一个 `TokenTracker` 与 `ContextWindowManager`；`pkg/agent/context_window.go:55-62` 的 failure count 也只有一份。所以会话 B 在尚未有自己的 LLM call 前，已继承会话 A 的 last usage 与 breaker。

同一问题也影响 `pkg/agent/round.go:163-167`：每个 session 退出时写入的是共享 tracker 累积 totals，不是该 session totals。`round.go:277-281` 的 legacy token budget 也用累积 totals，会被其他会话提前耗尽。

### 4. reactive no-op 被当作成功

```text
reactive_noop err_nil=true result_nil=true messages_unchanged=true
```

`ContextWindowManager.RunCompact` 在所有 strategy 都没有缩小 history 时返回 `(original, nil, nil)`（`pkg/agent/context_window.go:135-159`）。但 `pkg/agent/round.go:338-341` 只检查 `compactErr == nil`，所以会发出 `reactive_compact` 成功事件并以完全相同的 prompt 浪费一次重试。

### 5. 首轮 budget 没有可判定输入

```text
first_request action=0 estimated_tokens=2500 effective_window=100
```

`0` 是 `CompactNone`。`ShouldCompact` 只读上一次 provider usage（`pkg/agent/context_window.go:96-123`），首轮为 0；它的 Interface 根本不接收当前 request。canonical history estimator 也只计 history blocks，未计 system prompt、tool schemas、当前 query 与 images。因此首轮无法对完整 prompt 做 preflight budget。

## 现有测试盘点

| 层 | 文件 | 已覆盖 | 主要缺口 |
| --- | --- | --- | --- |
| legacy strategy | `compact_test.go`、`compact_micro_test.go` | snip/truncate/micro 的个别输出长度 | 没有共享 pairing 契约；Snip 反而期待 orphan；没有 legacy summary pairing test |
| legacy manager | `context_window_test.go`、`integration_test.go:230-266` | threshold、breaker、有减少即成功 | 没有 session isolation、首轮 full-request budget、no-op result、不变量门禁 |
| canonical pure Module | `contextmanager/contextmanager_test.go`、`compact_test.go`、`cache_test.go` | 理想完整 fixture 的 whole-group window/summary、boundary helper、cache signal | 没有损坏/缺失/重复/错序/batch pairing fixture；row corruption 预期静默跳过 |
| loop integration | `compact_loop_test.go` | boundary 被写入、per-conversation canonical summary breaker | 没有跑 `runNativeLoop`、proactive/reactive recovery 或 provider request |
| store replay | `compact_boundary_store_test.go`、`conversation_store_test.go` | 完整轨迹 role 还原、手动 boundary -> recent 回放 | 没有以 live compaction 顺序跨 restart，没有 append/load failure injection |
| round/provider | `round_test.go`、`agent_llm_adapter_test.go` | tool-use round 与 batch/stream 等价；adapter image | 没有 prompt-too-long compact，没有 OpenAI/Anthropic wire pairing 契约 |

targeted cohort 全部为绿，但这只证明现有预期被实现，不证明 ADR 不变量在 live 路径成立。

## canonical Interface 契约测试矩阵

| ID | 契约面 | fixture / fault | 必须断言 |
| --- | --- | --- | --- |
| CM-01 | Trajectory validation | text-only、单 tool、batch tools、error result、empty result、assistant text+tool | 每个 use ID 恰好有一个 result，每个 result 只引用先前 use，次序与乘数正确；error/empty result 不可删 |
| CM-02 | Invalid trajectory | missing use/result、duplicate ID/result、result-before-use、未知 block/role | 返回 typed error，不得返回 partial history，不得调 provider |
| CM-03 | Store decode | 损坏 JSON、缺 parent、中间行丢失 | fail-closed 且标明 row/message ID；不得 skip 后继续 |
| CM-04 | Full-request budget | under/exact/over threshold，含 system、tool schemas、current query、images | 首次 provider call 前就有决策；prepared request 不超 hard limit |
| CM-05 | Window | 多轮、batch tools、最新组自身超窗 | 只丢 whole groups，保持顺序/内容/pairing；最新组超窗不得假装可发送 |
| CM-06 | Summary | summarizer success/error/empty/cancel，合法多工具轨迹 | older/recent 都是 whole groups；boundary 非空、metadata 准确；cancel 不继续后台压缩 |
| CM-07 | Persist + restart | 真实 store 中 older/recent/boundary/current，重启后 replay | replay 等于「boundary summary + kept recent + later turns」，不重复、不丢 recent、无 orphan |
| CM-08 | Append failure | assistant use 成功、result append 失败；boundary append 失败 | session 失败/可重试，不得继续使用 partial trajectory；不得说 compact 成功 |
| CM-09 | Reactive recovery | prompt-too-long + changed/no-op/error/invalid output | 只有「strictly smaller + valid + in-budget」才重试一次；no-op 不发成功事件 |
| CM-10 | Session isolation | A/B 交错 usage、summary failure、并发 | usage、breaker、metrics 以 conversation/session 为 scope，B 不受 A 影响 |
| CM-11 | Provider Adapter | 同一 prepared context 送 OpenAI-compatible 与 Anthropic capture Adapter | wire sequence 符合各 provider ordering；batch use 后所有 result 都在下一个 assistant 之前 |
| CM-12 | Observability | window/summary/fallback/recovery/breaker | event 含 before/after budget、decision、reason、conversation ID；只在真正变更后报 success |

pairing helper 不应只比对 ID set；必须验证顺序、乘数、role 与每个 assistant batch 的完整 result 集。上述矩阵应作为每个 window/summary/micro-compaction/store/provider Adapter 共享的 contract suite，不再由各 Adapter 自写弱断言。

## 症状级验证路径

1. 用一条含error/empty result 的完整工具轨迹，通过真实 `runNativeLoop` 进入 proactive 与 `prompt_too_long` reactive 两条路径。
2. 在 provider capture Adapter 观测最终 wire request，不只检查内存 `[]Message`；断言 assistant `tool_calls` 与 tool messages 一一对应。
3. 用本地 strict provider stub 按 DeepSeek/OpenAI ordering 规则拒绝 orphan，先将当前实现锁成症状级红测试；不调用真实 LLM。
4. 修复后要求 provider stub 实际收到完整序列，且 reactive no-op 不产生第二次 provider call。
5. 再以真实 ConversationStore 跨重启回放，验证 summary + recent + later turns 一致；最后才在 deployed endpoint 走一次用户真实 Agent 路径。

## failure semantics 风险与建议

| 失败 | 当前行为 | 必要语义 |
| --- | --- | --- |
| corrupt/invalid history | skip row，或记录 warning 后单轮继续 | fail-closed；不调 provider，不在不可靠 parent 上追加 |
| summarizer error | canonical 回退 whole-group window；legacy summary 吞掉 error | 可降级到已验证的 whole-group window，但必须重算 full request 且发 degraded event；仍超窗则失败 |
| prompt-too-long + no-op | 假报 reactive success，原 prompt 重试 | 不重试；保留原 error 并附 compaction no-progress reason |
| persistence append failure | warning 后继续 | 当前 session 停止或进入明确可恢复状态，不得存出可回放 orphan |
| request cancellation | `maybeCompact` 使用 `context.Background()` | 传入 request context；cancel/timeout 后不继续摘要或写 boundary |
| newest group/full envelope 超窗 | canonical window 仍保留超窗 newest group | 必须有组内安全减量或 typed `context too large`；不得将已知超窗请求送 provider |
| cross-session usage/breaker | Engine 级共享 | 以 conversation/session 为状态 scope；全局只保留无状态配置/Adapter |

production tail-boundary 顺序缺陷已由主代理以真实 `ConversationStore` 复现：`persisted=5 resumed=1`。根因是 `maybeCompact` 将 boundary 追加在当前 leaf（即既有 recent 之后），但返回给当轮的是 `[boundary] + recent`（`pkg/agent/loop.go:587-596`）。下次 `MessagesAfterCompactBoundary` 从最后 boundary 开始取 suffix，所以上次 kept recent 全被丢掉。现有 store 测试手动按「boundary -> recent」写入，与 production 的「recent -> boundary」相反，因而制造了假绿；CM-07 必须改用 production write path。

## 建议的收敛与删除顺序

1. 先建立上述共享 contract suite 与 send-time trajectory validator，把现有三条 orphan 路径锁红。
2. 让 canonical Module 拥有「store replay -> full request budget -> window/summary -> validation -> decision」一条管道；provider/summary/store 只作 Adapter。
3. 以 canonical 管道取代 `round.go` 的 legacy manager，然后删除 `SnipStrategy`、legacy `SummarizeStrategy`、`ContextWindowManager` 与累积 `CheckBudget` 路径。Micro/Truncate 只有在通过同一 pairing contract 且由 canonical Module 调度时才可保留为 Adapter。
4. `ToLLMMessages` 目前在 live replay 中未使用（只注入与 nil-gating）；应删除 hypothetical seam，或改为唯一 strict decoder 并返回 error。
5. `PrefixStable` 只有测试调用，注释也说是 future Anthropic hook；要么纳入 provider Adapter 契约，要么删除并如实将 Phase 3 标为未落地。
