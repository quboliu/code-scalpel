# 05 交付总结与闭环

## 文档信息

- Task ID: 202606081214-unify-native-tool-use-loop
- 日期: 2026-06-08
- 状态: **代码完成（code-complete），待 live 冒烟闭环**

## 1. 变更说明

把 `pkg/agent` 的 native tool-use 双循环（`runStreamingNativeToolUse` / `runNativeToolUse`，近 600 行平行控制流）收敛为**单一深模块** `runNativeLoop`，仅保留一个内部 seam `roundProducer`：

- **新增** `pkg/agent/round.go`：`roundResult` / `roundProducer` interface / `batchProducer` / `streamingProducer` / `runNativeLoop`。
- **改派** `RunFreeForm`：`SupportsStreaming` → `runNativeLoop(streamingProducer)`；否则 `runNativeLoop(batchProducer)`；planner 兜底不动。
- **删除** 旧两函数（loop.go 675-1265）。
- **修复 3 个 bug**：
  1. streaming 跳过 `PartitionToolCalls` 导致非并发安全工具被并行执行 → 经共享循环体消除。
  2. `StreamAssembler.Result()` map 迭代导致 tool_use 顺序非确定 → 加 `order` 切片按到达序输出。
  3. batch 侧 `CompactCircuitBreaker` 用 `switch{case: break}` 只 break 了 switch 不中断循环 → 改 if/else。
- **指标统一**：LLM 调用标签 `native_stream`/`native_loop` → 单一 `native`；streaming 现也上报 duration。
- **测试**：新增 `round_test.go`（scripted fake 循环测 + streaming adapter 测 + 新旧等价契约测）；旧 3 处直调迁移为 batchProducer adapter 测试。

设计意图：生产恒走 streaming，而收敛前 streaming 是「功能更少且有并发 bug」那一支；本次让生产路径顺带获得 batching/预算/summary/deferred 等能力并修 bug，把「维护路径↔生产路径」对齐。

## 2. 已完成项

- ✅ 单循环体 + roundProducer seam（AC-1）
- ✅ streaming 能力对等（AC-2，详见 04 §3 对等表）
- ✅ 并发安全 bug 修复（AC-3）
- ✅ 测试面迁移到深模块 interface（AC-4）
- ✅ 新旧等价契约测试（AC-5）
- ✅ planner 零变化（AC-7）
- ✅ 构建 / vet / 单测 / api 回归全绿

## 3. 未完成项

- ⏳ **AC-6 真实 deployed endpoint 冒烟**：live stack 未启动，待 stack-up 后跑一轮真实 agent 对话核对事件序列。这是唯一未闭环项。

## 4. Follow-up（剔出本范围、记账）

- **extended thinking 端到端**：核查发现 `generationruntime.ChatCompletionRequest` 无 Thinking 字段，`ChatComplete` 与 `ChatCompleteStream` adapter 层均未透传——是预存 dormant 特性，非本次回归。循环体已统一设 `req.Thinking`（前向正确）。端到端接线（generationruntime + provider）属独立特性任务。

## 5. 闭环结论

- 代码层与契约层闭环：**是**。
- 完整闭环（含症状级 live 冒烟）：**否，待执行 AC-6**。
- 恢复上下文：S-6 任务在 TaskList 中 in_progress；起栈方式见 04 §4。
