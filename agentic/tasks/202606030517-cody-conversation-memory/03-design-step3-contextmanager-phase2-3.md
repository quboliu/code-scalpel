# 03 设计 — contextmanager Phase 2(压缩)+ Phase 3(prompt cache)

task: 202606030517-cody-conversation-memory
级别: A（多文件、核心循环挂点、store boundary 字段）

## 一、目标回顾

ADR 0016 §六 三阶段移植 CC contextmanager。Phase 1（token 预算窗口 + store-backed 回放）已 land。本切片做：

- **Phase 2 压缩**：超预算时召唤便宜模型把更旧的 turn-group 摘要成一段 compact summary，保留最近 N 个 turn-group verbatim；boundary marker 落库，resume 从 boundary 后起；连续失败熔断。
- **Phase 3 prompt cache**：按 provider 真实能力做。DeepSeek（OpenAI 兼容）= 自动磁盘前缀缓存，无显式 `cache_control` 字段 → 工作是「保证前缀稳定 + 压缩后重置 lineage（boundary 打断前缀）」+ 文档说明。

## 二、硬约束（ADR §十 / memory）

只升级不降级；不破坏 Phase 1；**绝不切散 tool_use↔tool_result 配对**（压缩/截断都以完整 turn-group 为单位）；标准重构、单测用真实形状。

## 三、现状关键事实

- `pkg/agent/contextmanager/contextmanager.go`：Phase 1 纯函数（`EstimateTokens` 4:3、`WindowToBudget` 以 turn-group 为粒度、`ToLLMMessages`、`groupTurns`/`startsNewTurn`）。
- `pkg/agent/loop.go:beginConversationMemory`：load → `windowFn` → prepend；`persistMessage` 落每条。memory 由 `SetConversationMemory(store, windowFn, toLLMFn)` 注入。
- `pkg/agent/conversation_store.go`：`LoadHistory` 从 leaf 沿 parentID 回溯到 root，返回 oldest→newest；`AppendMessage` 落库 + 进 tip。
- `internal/models/conversation.go`：`Message.Content` 是 `[]agent.ContentBlock` 的 JSON 串；`Role` 列允许任意 string（含 "system"）。
- Provider 边界（`pkg/api/router.go:agentLLMAdapter.ChatComplete`）：`SystemPromptBlocks` 被 join 成单 system 串送 OpenAI 兼容 API，`CacheControl` 字段在此被丢弃。`pkg/generation` 的 `ChatCompletionRequest` **无 cache 字段**。DeepSeek 用服务端自动前缀缓存（`prompt_cache_hit_tokens` 上报），不吃 `cache_control`。

## 四、Phase 2 设计

### 4.1 boundary 落库方案（不动 schema）

复用既有 `Message` 树。新增一种 ContentBlock 语义类型 `compact_boundary`：

```
ContentBlock{ Type: "compact_boundary", Text: <9 段摘要正文>, Content: <metadata JSON> }
```

- boundary 作为一条 `Role=system` 的 `Message` append 进树（parent = 摘要前最后一条消息），落 jsonb，跨重启存活。
- metadata（JSON 存进 `Content`）：`{type:"auto", pre_compact_tokens:N, last_message_before_uuid:"..."}`，对标 CC `compactMetadata`。
- 不需要 migration：`Content` 已是 jsonb，`Role` 已是 text。

### 4.2 resume 从 boundary 后起

`conversation_store.go` 新增 `MessagesAfterCompactBoundary(history []Message) []Message`（对标 CC `getMessagesAfterCompactBoundary`）：从尾向头找最后一条含 `compact_boundary` 块的 system 消息，返回 `[boundary, ...其后]`；无 boundary 则返回全量。`beginConversationMemory` load 后先过这个再 `windowFn`。

`LoadHistory` 的 boundary 消息：`Role=system` 且块为 `compact_boundary`，不命中 `isAllToolResult`，保持 system role，正常回放。

### 4.3 压缩入口与算法（contextmanager/compact.go）

纯逻辑 + 注入 summarizer（避免 import cycle，沿用 windowFn 注入范式）：

```go
type Summarizer func(ctx, history []agent.Message) (string, error) // 召唤便宜模型
type Compactor struct { Budget; KeepRecentGroups int; Summarize Summarizer }
func (c *Compactor) ShouldCompact(history) bool          // EstimateTokens(history) > Budget.Threshold()
func (c *Compactor) Compact(ctx, history) (CompactResult, error)
```

`Compact` 步骤（全部以 turn-group 为单位）：
1. `groupTurns(history)`，切出 `older = groups[:len-KeepRecent]`、`recent = groups[len-KeepRecent:]`。
2. older 为空 → 无可压缩，返回 `Compacted=false`（让 windowFn 兜底）。
3. `Summarize(ctx, flatten(older))` 出 9 段式摘要文本。
4. 组 boundary block（type=compact_boundary, Text=摘要, Content=metadata）。
5. 返回 `CompactResult{ Boundary, Recent: flatten(recent), Compacted:true }`。

**配对完整性**：older/recent 均以完整 group 切分，summarize 只读 older 文本（不回放 tool block），recent 原样保留 → 永不产生孤儿 tool_result。

### 4.4 触发点 + 熔断（loop.go beginConversationMemory）

`SetConversationMemory` 扩参，注入 `compactor *contextmanager.Compactor`（含 summarize 闭包，闭包内调 `l.llm.Complete` 便宜模型）+ boundary 落库回调。

`beginConversationMemory`：
1. `LoadHistory` → `MessagesAfterCompactBoundary` → `loaded`。
2. `if compactor != nil && compactor.ShouldCompact(loaded)`：
   - 熔断：读 conversation 级连续失败计数（内存 map，key=convID，`MaxConsecutiveCompactFailures=3`）。≥3 跳过压缩，直接 windowFn。
   - `Compact(ctx, loaded)`：成功 → `persistMessage(system, [boundary])` 落库；`loaded = [boundary] + recent`；失败计数清零。失败 → 计数++，`loaded` 不变，走 windowFn 兜底（不死循环）。
3. `windowFn(loaded)` 仍兜底（压缩后仍超预算 → 丢最旧 group，Phase 1 行为不变）。

注入缺省（compactor==nil，如未配便宜模型）→ 完全等价 Phase 1，零降级。

### 4.5 摘要模板（9 段，按本项目裁剪，中文）

对标 cc spec §4.1 BASE_COMPACT_PROMPT 9 段：主要诉求/技术概念/文件与代码/错误与修复/问题解决/全部用户消息/待办/当前工作/下一步。NO_TOOLS preamble（纯文本、勿调工具）。摘要由便宜模型（`l.model` 或配置的 compact 模型）经 `Complete` 出。

## 五、Phase 3 设计（按 provider 真实能力）

**DeepSeek/OpenAI 兼容**：服务端自动前缀缓存，无 `cache_control` 入参。本项目当前 provider 即此类。结论：

- Phase 3 = **保证前缀稳定**：system prompt（已是稳定块）+ tools 定义 + 历史前缀逐轮不无谓变动；压缩发生时 boundary 天然打断前缀（缓存 key 变了）= **lineage 重置自动发生**，无需显式 reset 代码。
- 已有 `SystemPromptBlock.CacheControl="ephemeral"`（system_prompt.go）保留——对 Anthropic 类 provider 生效；对 DeepSeek 被 adapter join 丢弃（无害）。
- 不硬塞 DeepSeek 不支持的字段。新增 `pkg/agent/contextmanager/cache.go`：文档化 + `CachePrefixStable(history)` 纯判定（boundary 后前缀是否稳定，供未来 Anthropic provider 接 cache_control 时复用 lineage 信号）+ 单测。
- 落文档：`05-delivery` 写明 DeepSeek 前缀缓存结论。

## 六、改动清单

- `pkg/agent/contextmanager/compact.go`（新）：Compactor / CompactResult / boundary block 构造 / 9 段模板。
- `pkg/agent/contextmanager/cache.go`（新）：Phase 3 lineage 判定 + 文档。
- `pkg/agent/contextmanager/compact_test.go`、`cache_test.go`（新）：真实形状单测。
- `pkg/agent/conversation_store.go`：新增 `MessagesAfterCompactBoundary`。
- `pkg/agent/loop.go`：`SetConversationMemory` 扩参（compactor）；`beginConversationMemory` 接压缩 + 熔断；boundary 落库。
- `pkg/api/router.go`：注入 compactor（summarize 闭包调便宜模型）。
- 不碰 tools/registry/drawchat/QA/cody adapter。

## 七、兼容性 / 回滚

- compactor==nil → Phase 1 行为零变化（缺省安全）。
- boundary 用既有 jsonb + 既有 role 列，无 schema migration，可回滚（删 boundary 消息即回 Phase 1 全量回放）。
- 熔断防死循环。

## 八、验证

- `go build ./...` + `go vet ./...` + `go test ./pkg/agent/...`。
- 单测：超长含 tool_use/tool_result 历史 → 压缩后无孤儿、boundary 后回放完整、Phase 1 不回退。绝不 docker/live。
