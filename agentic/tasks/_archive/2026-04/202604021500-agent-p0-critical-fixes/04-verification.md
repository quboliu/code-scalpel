# 部署与验证

## 文档信息

- Task ID: 202604021500-agent-p0-critical-fixes
- 日期: 2026-04-02

## 编译检查

```
go build ./... → BUILD OK
```

## 单元测试

```
go test ./pkg/agent/... -count=1 → 64 PASS, 0 FAIL
go test ./pkg/agent/tools/... → 7 PASS, 0 FAIL
```

### 新增测试（本次）

| 测试文件 | 测试数 | 覆盖组件 |
|----------|--------|----------|
| `context_window_test.go` | 3 | ContextWindowManager 多阈值检测、熔断机制、RunCompact |
| `token_tracker_test.go` | 4 | TokenTracker Update/UpdateFromCounts、EstimateTokens、EstimateMessagesTokens |
| `tool_result_budget_test.go` | 4 | ProcessResult 小结果/大结果、ProcessBatch、PreviewChars 边界 |
| `system_prompt_test.go` | 6 | Build 基础、BudgetHint、ToolsHint、Cacheable、RelayContext、Reset |
| `tool_partition_test.go` | 4 | AllConcurrent、AllSerial、Mixed、UnknownTool |
| `streaming_test.go` | 4 | TextOnly、ToolUse、MultipleToolUses、PartialDelta |
| `dispatcher_test.go` | 2 | Clone 独立性、Dispatch+Middleware |

### 现有测试（回归）

所有 37 个现有测试未受影响：
- `TestAgentLoop_NativeToolUse_EndTurn` ✅
- `TestAgentLoop_NativeToolUse_ToolCall` ✅
- `TestAgentLoop_FallbackToPlanner` ✅
- `TestToolDispatcher_*` (5 个) ✅
- `TestSnipStrategy` / `TestTruncateStrategy` ✅
- `TestExecuteStrategy_*` / `TestExecuteFreeForm_*` (recovery 测试) ✅
- `TestRegisterGraphToolsCount` / `TestToolInterfaceCompliance` ✅

## 验证结果

| 项目 | 状态 |
|------|------|
| 全量编译 | ✅ 通过 |
| 现有测试回归 | ✅ 全部通过 |
| 新增测试 | ✅ 27 个全部通过 |
| 向后兼容 | ✅ 不破坏 Planner 模式 |
