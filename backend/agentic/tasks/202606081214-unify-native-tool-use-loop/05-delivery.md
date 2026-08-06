# 05 交付总结与闭环

## 文档信息

- Task ID: 202606081214-unify-native-tool-use-loop
- 日期: 2026-06-08
- 状态: **已闭环（code + 契约 + 真实 endpoint 冒烟全通过）**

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
- ✅ **AC-6 真实 deployed endpoint 冒烟**：重建 server 部署到现有栈，`scripts/agent-loop-smoke.sh` 两路径全绿（public EndTurn + authed 工具路径，含 tool_use_summary 在 streaming 上的新增确认）
- ✅ 冒烟流程已固化为脚本，凭证位置已记档（见 `scripts/agent-loop-smoke.sh` 头注 + 本仓 `.api_key`）

## 3. 未完成项

- 无（本任务范围内全部闭环）。

## 4. Follow-up（剔出本范围、记账）

- **extended thinking 端到端**：核查发现 `generationruntime.ChatCompletionRequest` 无 Thinking 字段，`ChatComplete` 与 `ChatCompleteStream` adapter 层均未透传——是预存 dormant 特性，非本次回归。循环体已统一设 `req.Thinking`（前向正确）。端到端接线（generationruntime + provider）属独立特性任务。

## 5. 闭环结论

- 代码层 + 契约层 + 症状层（真实 endpoint 冒烟）：**全部闭环**。
- 回归冒烟：随时 `scripts/agent-loop-smoke.sh`（默认打 :8080，需栈在跑；带改动重建 server 见脚本头注）。
- 凭证固化：LLM key = repo 根 `.api_key`（server 经 compose 挂载自带）；demo 账户默认 = `internal/config/config.go` 的 `DEMO_USER_*` envDefault。
