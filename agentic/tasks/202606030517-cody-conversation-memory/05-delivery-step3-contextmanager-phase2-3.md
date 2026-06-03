# 05 交付 — contextmanager Phase 2(压缩)+ Phase 3(prompt cache)

task: 202606030517-cody-conversation-memory
worktree: `feat/contextmanager-phase2-3`（从 main e0865fb0）
分支: `feat/contextmanager-phase2-3`

## 变更说明

### Phase 2 — 压缩（超长会话不丢史）

把 Phase 1「超预算只丢最旧 turn-group」升级为「召唤便宜模型把更旧 turn-group 摘要成一段 compact summary，保留最近 N 个 turn-group verbatim」。

- **摘要模型/模板**：复用 loop 自带 LLM（`l.llm` + `l.model`），用 9 段式 CC 模板（`contextmanager.CompactSummaryInstructions`，中文裁剪 + NO-TOOLS preamble）。摘要逻辑落在 `AgentLoop.SummarizeHistory`（loop 已持有 LLM；contextmanager 保持 LLM-free），由 router 注入到 `contextmanager.Compactor.Summarize` 闭包。
- **boundary 落库**：boundary 复用既有 `Message` 树——一条 `Role=system`、单 `compact_boundary` ContentBlock（Text=摘要、Content=metadata JSON）。落既有 jsonb，**无 schema migration**，跨重启存活。
- **resume 从 boundary 起**：`contextmanager.MessagesAfterCompactBoundary`（对标 CC `getMessagesAfterCompactBoundary`）从尾找最后一条 boundary、返回 `[boundary]++其后`。`beginConversationMemory` load 后先过它再压缩再 window。
- **触发点 + 熔断**：`beginConversationMemory` 调模型前，`Compactor.ShouldCompact`（与 Phase 1 同一 EstimateTokens+Threshold）超阈值 → `maybeCompact`。连续失败计数（per-conversation，内存 map）≥3（`MAX_CONSECUTIVE_AUTOCOMPACT_FAILURES`）跳闸停试，不死循环；成功清零；失败/无可压缩都回落 Phase 1 windowing。
- **配对完整性**：压缩/截断全程以 `groupTurns` 完整 turn-group 为单位。older/recent 各是整数个 group，summarizer 只读 older 的文本（不回放 tool block），recent 原样保留 → 绝不产生孤儿 tool_result。单测 `TestCompact_NeverSplitsToolPairing_AndBoundaryReplayUsable` + 真实 store 往返 `TestCompactBoundaryPersistsAndResumes` 断言无孤儿、boundary 后回放可用。
- **boundary 回放**：`BoundaryToReplayMessages` 把 compact_boundary 块在送模型前重写成普通 user text（provider 文本提取器只认 text 块，否则摘要会在 API 边界丢失）；落库行仍是 typed boundary（下次 load 仍可 `MessagesAfterCompactBoundary` 定位）。

### Phase 3 — prompt cache 断点（按 provider 真实能力）

**DeepSeek 前缀缓存结论**：本项目现役 provider = DeepSeek / OpenAI 兼容，prompt cache 是**服务端自动磁盘前缀缓存**，**无 `cache_control`/ephemeral 入参**（API 自己匹配相邻请求的最长公共前缀，经 `usage.prompt_cache_hit_tokens` 上报）。且 `agentLLMAdapter`（router.go）把 `SystemPromptBlocks` join 成单 system 串送 OpenAI 形请求，ContentBlock 级 cache_control 在此本就被丢。

所以 Phase 3 对 DeepSeek **不硬塞不支持的字段**，落为：

1. **保证前缀稳定**：system prompt 已是稳定块、tools/历史前缀逐轮不无谓变动 → 服务端自动前缀缓存自然命中。
2. **压缩 = lineage 自动重置**：压缩发生时 boundary 改写了前缀，缓存 key 自然变 → 无需显式 reset 代码。
3. 提供纯判定 `contextmanager.PrefixStable(replayHistory)`：boundary 在 head（压缩后那一轮）= lineage 打断，否则稳定。对 DeepSeek 是信息性的；为未来接 Anthropic provider（支持显式 cache_control）保留 lineage 信号 hook。既有 `SystemPromptBlock.CacheControl="ephemeral"` 保留，对 Anthropic 类生效、对 DeepSeek 无害。

文档化在 `pkg/agent/contextmanager/cache.go` 顶部注释 + 本文件。

## 改动文件

- 新增 `pkg/agent/contextmanager/compact.go`（Compactor / CompactResult / boundary 构造 / MessagesAfterCompactBoundary / BoundaryToReplayMessages / 9 段模板）。
- 新增 `pkg/agent/contextmanager/cache.go`（Phase 3 lineage 判定 + provider 能力文档）。
- 新增单测：`compact_test.go`、`cache_test.go`（contextmanager）；`compact_loop_test.go`、`compact_boundary_store_test.go`（pkg/agent，避开 import cycle，build 字面 boundary）。
- 改 `pkg/agent/loop.go`：loop 加 compaction 闭包字段 + 熔断 map；`SetCompactor`；`beginConversationMemory` 接 after-boundary + maybeCompact + boundary 回放重写；`SummarizeHistory`。
- 改 `pkg/agent/engine.go`：`SetCompactor` / `SummarizeHistory` 透传。
- 改 `pkg/api/router.go`：构造 `Compactor`（KeepRecentGroups=4、共享 convBudget、summarizer 调 engine LLM）+ `SetCompactor`。
- 未碰 tools/registry/drawchat/QA/cody adapter。

## 验证

`go build ./...` + `go vet ./...` + `go test ./pkg/agent/...` 全绿。详见 04。绝不 docker/live。

## 零降级闭环

- compactor 未注入（无便宜模型）→ `maybeCompact` no-op，行为 = 纯 Phase 1，零变化。
- Phase 1 全部单测随回归通过，未改其语义。
- boundary 用既有 jsonb + role 列，无 migration，可回滚（删 boundary 即回 Phase 1 全量回放）。
- 熔断防死循环；失败永远回落 windowing，不卡死、不丢当前轮。
- 配对完整性以 turn-group 为单位贯穿压缩/截断/回放，单测断言无孤儿 + boundary 回放可用。

## 闭环结论

Phase 2 压缩 + Phase 3 cache（按 DeepSeek 真实能力）已实现并通过 build/vet/test，Phase 1 不回退、零降级。待主控 review + merge + 后续 live `frontend-verify`（live 验证不在本 worktree 范围）。
