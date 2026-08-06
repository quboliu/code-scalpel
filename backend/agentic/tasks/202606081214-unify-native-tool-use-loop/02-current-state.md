# 02 现状分析

## 文档信息

- Task ID: 202606081214-unify-native-tool-use-loop
- 日期: 2026-06-08

## 1. 当前实现位置

- 分派入口: `pkg/agent/loop.go:423` `RunFreeForm` → `:434-440` 选路 `streaming > native(batch) > planner`。
- 流式循环: `pkg/agent/loop.go:674` `runStreamingNativeToolUse`（约 240 行）。
- 非流式循环: `pkg/agent/loop.go:930` `runNativeToolUse`（约 330 行）。
- planner 兜底（**本任务不动**）: `pkg/agent/loop.go:1504` `runPlannerBased`。
- 共享的单工具执行核心: `pkg/agent/loop.go:1271` `executeNativeToolStepWithNum`（已被两路复用）。
- 并发/串行分批: `pkg/agent/loop.go:1179` `PartitionToolCalls` + `:1337` `executeToolBatchConcurrent`（**仅 batch 路使用**）。
- LLM provider 适配: `pkg/api/router.go:310` `agentLLMAdapter.SupportsStreaming`、`:317` `ChatCompleteStream`。
- 能力判定: `pkg/agent/loop.go:390` `SupportsNativeToolUse`、`:398` `SupportsStreaming`。

## 2. 关键路径与调用链

```
RunFreeForm
  └─ SupportsStreaming()?  (router.go:310: provider 实现 StreamingFunctionCallingProvider 即真)
       ├─ 是 → runStreamingNativeToolUse   ← 生产实际路径
       ├─ 否 & SupportsNativeToolUse() → runNativeToolUse(batch)   ← 今天无 provider 命中
       └─ 否 → runPlannerBased (legacy)
```

生产 provider：`pkg/generation/deepseek.go:13` `DeepSeekClient` 内嵌 `*OpenAICompatibleClient`；`openai_compatible.go` 实现 `StreamingFunctionCallingProvider`（`provider.go:161`，方法 `CompleteChatStreamEvents`）；`anthropic.go` 同。**故生产 `SupportsStreaming()` 恒真 → 永走 streaming。**

## 3. 两路逐项对照（漂移证据）

两函数共享但**各自复制**的部分（逐行近似一致）：

- 退出时 token 指标 writeback（defer）。
- `beginConversationMemory` + persist user 消息。
- skill mode tool 过滤（`registry.Filter`）。
- tool scope 建立、memory recall（project + global）。
- for-round 主循环、取消/超时检查。
- context window 管理（`ShouldCompact` / `RunCompact`）。
- `PromptContext` 构建、prompt builder 选择（public_advisor/advisor/skill）。
- 追加 assistant 消息 + persist。
- stop-reason switch：EndTurn / ToolUse / MaxTokens。
- 收尾 `SetSuccess` + `session_done`。

**仅 batch 路有**：

| 能力 | 位置 |
| --- | --- |
| deferred tools + `tool_search` 元工具 | loop.go:957-971, 1145-1176 |
| extended thinking 配置（`req.Thinking`） | loop.go:1083-1089 |
| `PartitionToolCalls` 并发/串行分批 | loop.go:1179-1192 |
| batch 级 `MaxPerMessageChars` 预算 | loop.go:1197-1210 |
| `tool_use_summary` 事件 | loop.go:1215-1229 |
| legacy token 预算检查（`contextMgr.CheckBudget`） | loop.go:1038-1044 |
| 反应式 compact 带 `hasAttemptedReactiveCompact` guard | loop.go:1098-1107 |

**仅 streaming 路有**：

| 能力 | 位置 |
| --- | --- |
| 边到边执行工具（`go runTool` per 完成的 tool_use） | loop.go:841-854 |
| text_delta / thinking_delta / tool_use_start 实时转发 | loop.go:823-833 |
| `StreamAssembler` 装配响应 + token 累计 | loop.go:808, 866-869 |

## 4. 已知问题

1. **streaming 并发安全 bug（实质性）**：loop.go:841-854 对所有完成的 tool_use 一律 `go runTool`（仅 `useSkillToolName` 串行），**完全绕过** `PartitionToolCalls` 的并发安全分组——标注非并发安全的工具在生产被并行执行。batch 路（loop.go:1179-1192）才正确分批。
2. **生产路径欠功能**：上表「仅 batch 路有」的能力，生产命中的 streaming 路全缺。
3. **测试面错位**：`loop_test.go` / `integration_test.go` 等用非流式 `ChatComplete` mock → 覆盖的是几乎不跑的 batch 路；生产 streaming 路缺确定性单测。
4. **指标语义漂移**：streaming 用标签 `native_stream`（loop.go:870），batch 用 `native_loop`（loop.go:1094/1115）——同一逻辑两套标签。
5. **streaming 工具结果按完成顺序收集**（loop.go:860-863 经 channel），与 batch 的请求顺序不同；虽 tool_result 经 id 配对对 API 无碍，但属行为差异。

## 5. 依赖归类（用于确定测试方式）

- LLM provider：已是 **port**（`l.llm`），属「Remote/External，注入式」。测试用 fake/mock adapter 合法（DEEPENING.md 类别 3/4）。
- `contextWindowMgr` / `tokenTracker` / `store` / `events` / `registry` / `resultMgr`：进程内（in-process / local-substitutable），可经深模块 interface 直接测。
- **结论**：外部依赖早在 seam 后；本次深化是**内部合并**，内部 seam = `roundProducer`（「一个 round 怎么被驱动」）。

## 6. 影响上下游

- 上游：`RunFreeForm` 分派逻辑保持（仍按能力选 producer），仅循环体收敛。
- 下游：SSE 事件消费方（前端 Cody/Draw/Doc/code-agent）——必须保持事件序列对等。
- 旁路：`runPlannerBased` 独立，不受影响。
