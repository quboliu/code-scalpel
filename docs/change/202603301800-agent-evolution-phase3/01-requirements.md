# 需求分析：Agent 框架演进 Phase 3 — 并行化与多 Agent

## 需求背景

Phase 1-2 完成了基础加固和上下文工程。Phase 3 引入并行执行能力和多 Agent 协作模式，大幅提升复杂任务的效率和质量。

参考 Anthropic 文章：
- *Advanced Tool Use*：并行工具调用（asyncio.gather 消除中间推理传递）
- *Multi-Agent Research System*：Orchestrator-Worker 并行子 Agent 降低耗时 90%
- *Harness Design*：分离 Generator 和 Evaluator（自评价不可靠）

## 目标

1. **并行工具调用**：Planner 可返回多个互不依赖的工具调用，Engine 用 errgroup 并行执行
2. **Orchestrator-Worker**：Lead Agent 分解任务 → 并行子 Session → 精炼摘要 → 聚合报告
3. **Evaluator**：独立评估 Synthesizer 产出质量，不达标时反馈修改意见重新生成

## 非目标

- 不涉及跨 Session 状态接力（Phase 4）
- 不涉及评估框架建设（Phase 5）
- 不改变前端展示（前端适配后续单独做）

## 影响范围

| 文件 | 变更类型 |
|------|----------|
| `pkg/agent/types.go` | 扩展 plannedAction 增加 Parallel |
| `pkg/agent/engine.go` | 增加并行执行分支 |
| `pkg/agent/planner.go` | prompt 增加并行调用说明 |
| `pkg/agent/orchestrator.go` | 新建：多 Agent 编排器 |
| `pkg/agent/evaluator.go` | 新建：输出质量评估器 |
| `pkg/agent/synthesizer.go` | 增加 SynthesizeWithFeedback |
| `internal/config/config.go` | 增加 Orchestrator/Evaluator 配置 |

## 验收标准

1. Planner 可返回 `parallel` 字段包含多个工具调用，Engine 并行执行并合并结果
2. Orchestrator 可分解任务为子 Session，并行执行后聚合报告
3. Evaluator 可评估报告质量，不达标时触发最多 2 次重新 Synthesis
4. 所有现有测试通过
