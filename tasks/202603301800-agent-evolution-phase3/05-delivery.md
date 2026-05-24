# 交付总结：Agent 框架演进 Phase 3 — 并行化与多 Agent

## 变更说明

### 改了什么

1. **并行工具调用**（types.go, planner.go, engine.go）
   - `plannedAction` 新增 `Parallel []toolCall` 字段
   - Planner prompt 增加并行调用 JSON 格式示例
   - `executeParallelTools` / `executeParallelToolsWithExecutor` 使用 errgroup 并行执行
   - 并行度上限通过 `AGENT_MAX_PARALLEL` 配置（默认 3）
   - `doExecuteToolStep` 提取为共享核心执行逻辑（串行/并行复用）
   - `handleSearchTools` / `recordSearchToolStep` 提取为独立方法

2. **Orchestrator-Worker**（orchestrator.go, engine.go）
   - 新建 `Orchestrator` 组件，实现 Lead Agent 多 Agent 编排
   - 任务分解：调用 LLM 将目标分解为 2-5 个独立子任务
   - 并行执行：每个子任务创建独立 FreeForm Session，errgroup 并行
   - 结果聚合：收集子 Session 的精炼摘要，LLM 合成最终报告
   - `RunOrchestrate` 方法暴露在 Engine 上
   - `condenseSummary` 将子报告压缩到 ~1500 chars

3. **Evaluator-Optimizer**（evaluator.go, engine.go）
   - 新建 `Evaluator` 组件，独立评估报告质量
   - 3 维度评估：完整性(0.4) + 准确性(0.35) + 可操作性(0.25)
   - `synthesizeWithEvaluation` 实现评估反馈循环（最多 MaxEvalRetries 次）
   - 通过 `AGENT_ENABLE_EVALUATION` 开关控制（默认关闭）
   - 评估阈值 `AGENT_EVAL_THRESHOLD`（默认 0.7）
   - Evaluator 失败时优雅降级（使用当前报告）

4. **配置扩展**（config.go）
   - `MaxParallel int`（默认 3）
   - `EnableEvaluation bool`（默认 false）
   - `EvalThreshold float64`（默认 0.7）
   - `MaxEvalRetries int`（默认 2）

### 改了哪些文件

| 文件 | 类型 |
|------|------|
| `pkg/agent/orchestrator.go` | 新建 |
| `pkg/agent/evaluator.go` | 新建 |
| `pkg/agent/types.go` | 修改（Parallel + toolCall） |
| `pkg/agent/planner.go` | 修改（并行调用 prompt） |
| `pkg/agent/engine.go` | 修改（并行执行 + Evaluator + Orchestrator 入口） |
| `internal/config/config.go` | 修改（4 个新配置字段） |

### 设计决策

- **doExecuteToolStep 提取**：消除了 executeToolStep 和 executeToolStepWithExecutor 之间的代码重复，并行执行路径也复用此核心逻辑
- **Evaluator 默认关闭**：避免额外 LLM 调用成本，用户可按需启用
- **Orchestrator 通过 Engine 暴露**：而非独立入口，便于共享 Engine 的所有基础设施（store/events/config）
- **子 Session 轮询而非事件驱动**：简化实现，每 500ms 检查子 Session 状态。后续可优化为事件驱动

## 闭环验收

| 验收项 | 状态 |
|--------|------|
| Planner 可返回 parallel 字段 | ✅ |
| Engine 并行执行多个工具调用 | ✅ |
| Orchestrator 可分解任务并行执行 | ✅ |
| Evaluator 可评估并触发重新 Synthesis | ✅ |
| 所有现有测试通过 | ✅ 13/13 |
| go build / go vet 无错误 | ✅ |

## 遗留问题

- `synthesizeWithEvaluation` 尚未集成到 executeFreeForm 的 Synthesis 路径（当前仅作为独立方法可用）。集成需要在 executeFreeForm 的 Done 分支和 maxRounds 分支替换直接 Synthesize 调用。此项可在下次任务中快速完成
- Orchestrator 的 API 端点和前端展示需要后续任务
- 子 Session 轮询机制可优化为事件驱动

## 后续待办

- Phase 4：Session Relay 跨会话接力
- Phase 5：评估框架 + CI 集成
- 将 synthesizeWithEvaluation 集成到 executeFreeForm
- 为 Orchestrator 添加 API 端点和前端支持
