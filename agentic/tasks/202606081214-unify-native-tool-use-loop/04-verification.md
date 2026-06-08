# 04 部署与验证

## 文档信息

- Task ID: 202606081214-unify-native-tool-use-loop
- 日期: 2026-06-08

## 1. 构建验证

| 项 | 命令 | 结果 |
| --- | --- | --- |
| 全项目编译 | `go build ./...` | ✅ exit 0 |
| agent 包静态检查 | `go vet ./pkg/agent/` | ✅ 无告警 |

## 2. 单元测试验证

| 项 | 命令 | 结果 |
| --- | --- | --- |
| agent 全包 | `go test ./pkg/agent/...` | ✅ ok（含 contextmanager / tools / drawtools 子包） |
| api 回归（router adapter 等） | `go test ./pkg/api/...` | ✅ ok |

### 2.1 新增测试（落在深模块 interface 上）

文件 `pkg/agent/round_test.go`：

- `TestRunNativeLoop_EndTurn_ScriptedProducer`：scripted `roundProducer` fake 驱动循环体 → EndTurn 分支成功收尾。
- `TestRunNativeLoop_ToolUseThenEndTurn_ScriptedProducer`：ToolUse → 循环体经 `PartitionToolCalls` 执行工具 → 把 `RoleTool` 结果喂回第 2 轮请求（断言第 2 轮 req.Messages 含 tool_result，证明工具执行在循环体）。
- `TestRunNativeLoop_MaxTokensRecovery_ScriptedProducer`：MaxTokens → 自动续轮 → EndTurn。
- `TestStreamingProducer_AssemblesAndEmitsDeltas`：streaming adapter 装配 + 至少一条 text_delta 生成阶段事件 + 2 个 tool_use 块。
- `TestProducerEquivalence_BatchVsStreaming`（**cutover 门禁**）：同一 `ChatCompletionResult` 经 `streamEventsFromResult` 降为等价事件流，分别喂 `batchProducer` 与 `streamingProducer`，断言 `Content`（顺序敏感）/`StopReason`/`Usage` 三者一致。

### 2.2 迁移测试（replace 不 layer）

旧 `loop_test.go` / `use_skill_scope_test.go` 中直调 `runNativeToolUse` 的 3 处，改为 `runNativeLoop(ctx, &batchProducer{l: loop}, …)`——成为 batchProducer adapter 测试，全部通过。

## 3. 能力对等表核对（streaming 生产路径）

| 能力 | 收敛前 streaming | 收敛后 streaming | 来源 |
| --- | --- | --- | --- |
| `PartitionToolCalls` 并发安全分批 | ❌（裸 `go runTool`，bug） | ✅ | 共享循环体 |
| 非并发安全工具不被并行 | ❌ | ✅（bug 修复） | 共享循环体 |
| batch 级 `MaxPerMessageChars` 预算 | ❌ | ✅ | 共享循环体 |
| `tool_use_summary` 事件 | ❌ | ✅ | 共享循环体 |
| deferred-tools + `tool_search` | ❌ | ✅ | 共享循环体 |
| legacy token 预算检查 | ❌ | ✅ | 共享循环体 |
| compact circuit-breaker 真正中断循环 | ✅（原 if/else 正确） | ✅ | 修了 batch 侧 switch-break bug |
| text_delta / thinking_delta / tool_use_start 实时转发 | ✅ | ✅ | streamingProducer |
| tool_use 块确定性顺序 | ❌（map 迭代） | ✅ | assembler `order` 修复 |
| extended thinking 端到端 | ❌（adapter 丢弃，dormant） | ❌（同前，超范围） | 见 03 §5 follow-up |

结论：除「extended thinking 端到端」属预存 dormant 特性、明确剔出范围外，streaming 生产路径达到或超过收敛前的 batch 路能力，且修复 2 个潜在 bug（并发安全、map 顺序）+ 1 个 batch 侧 bug（circuit-breaker break）。

## 4. 冒烟验证（真实 deployed endpoint）

- 状态：**待执行**。`docker compose ps` 显示 live stack 未启动。
- 计划：起 `deployments/docker-compose.yml` 栈（server 镜像含本改动）→ 配 `.api_key` → 经前端/agent endpoint 跑一轮真实 Cody/agent 对话 → 核对 SSE 事件序列（text_delta → tool_use_start → step_start → tool_result → session_done）+ 工具真执行 + 答案返回。
- 纪律：绝不用模拟替代（memory `feedback_verify_real_not_simulate`）。
- 风险提示：本改动翻转了「维护路径↔生产路径」，等价契约测试已在代码层守住 cutover；live 冒烟是集成层（真实流装配 + 前端事件消费）的最终证据，未跑前不宣称完全闭环。

## 5. 监控观察点

- `AgentLLMCallsTotal{kind="native"}` 成功/失败计数（注意标签已从 native_stream/native_loop 统一为 native）。
- `AgentLLMCallDuration{kind="native"}`（streaming 现也上报）。
- agent session 成功率、token 指标。

## 6. 验证结论

- 代码层 + 契约层：✅ 通过（构建、vet、单测、等价契约、能力对等表）。
- 症状层（真实 endpoint 冒烟）：⏳ 待 stack-up 后执行。
- 未达完全闭环前，05 标记「代码完成，待 live 冒烟」。
