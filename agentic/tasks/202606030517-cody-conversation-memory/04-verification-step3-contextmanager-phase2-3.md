# 04 验证 — contextmanager Phase 2/3

task: 202606030517-cody-conversation-memory
范围: worktree feat/contextmanager-phase2-3（从 main）。绝不 docker/live。

## 命令与结果

- `go build ./...` → 通过（无输出）。
- `go vet ./...` → 通过（无输出）。
- `go test ./pkg/agent/...` → 全绿：
  - `pkg/agent` ok
  - `pkg/agent/contextmanager` ok
  - `pkg/agent/tools`、`pkg/agent/tools/drawtools` ok

## 关键单测（真实形状）

### Phase 2 压缩（contextmanager/compact_test.go）

- `TestCompact_NeverSplitsToolPairing_AndBoundaryReplayUsable`：构造 8 个含 tool_use/tool_result 的完整 turn-group 超长历史，压缩后断言：
  - summarizer 只看到 older 4 个 group（16 条），never 看到 kept-recent 后缀；
  - kept-recent（16 条）无孤儿 tool 配对；
  - `[boundary]++recent` 经 `BoundaryToReplayMessages` 重写后，首条变成带摘要文本的 user 消息，整条回放无孤儿。
- `TestShouldCompact_*`：nil summarizer 永不压缩 / under-budget 不压缩 / group≤keepRecent 不压缩 / over-budget+有 older 才压缩。
- `TestCompact_BoundaryMetadataRoundTrips`：boundary metadata JSON 往返完好。
- `TestCompact_SummarizerErrorIsSoftFailure` / `TestCompact_EmptySummaryNotApplied`：失败/空摘要均 Compacted=false（不拿空摘要替换真史）。
- `TestCompact_KeepRecentClampedToOne`：KeepRecentGroups<=0 至少保 1 个 group。

### boundary 落库 + resume（pkg/agent）

- `TestCompactBoundaryPersistsAndResumes`：用真实 ConversationStore（in-memory SQLite）落 7 条（older tool 组 + boundary + recent tool 组），LoadHistory 重载后：boundary 以 system/compact_boundary 存活、summary+metadata 完好；boundary 之后的 kept-recent 后缀无孤儿、tool_result carrier 正确 replay 成 RoleTool（ADR §二 pairing remap）。

### 循环熔断（pkg/agent/compact_loop_test.go）

- `TestMaybeCompact_PersistsBoundaryAndReplaces`：成功压缩落 boundary 进 store、返回 [boundary]++recent、失败计数清零。
- `TestMaybeCompact_CircuitBreaker`：连续 3 次失败计数到阈值；第 4 次 breaker 跳闸不再调 summarizer（不死循环），返回原 history 走 Phase 1 windowing。
- `TestMaybeCompact_NoCompactorIsNoOp`：未注入 compactor → no-op（零降级）。

### Phase 3 cache lineage（contextmanager/cache_test.go）

- `TestPrefixStable_*`：空/普通轮 = 稳定；压缩后那一轮（boundary 在 head）= lineage 打断；boundary 不在 head = 稳定。

## Phase 1 不回退

`contextmanager` 全部 Phase 1 用例（EstimateTokens / WindowToBudget / ToLLMMessages / BudgetThreshold）随回归一并通过，未改其行为。
