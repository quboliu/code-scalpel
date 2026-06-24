# 方案设计：Agent 框架演进 Phase 3

## 1. 并行工具调用

### plannedAction 扩展
增加 `Parallel []ToolCall` 字段。当 Planner 判断多个工具调用互不依赖时，可一次返回多个。

### 执行逻辑
Engine 用 `golang.org/x/sync/errgroup` 并行执行，并行度上限 `MaxParallel`（默认 3）。

### Planner Prompt
增加并行调用的 JSON 格式示例和使用指南。

## 2. Orchestrator-Worker

### 设计
新组件 `Orchestrator`，接收用户目标后：
1. 调用 LLM 分解为子任务（每个有独立目标和工具范围）
2. 为每个子任务创建独立 FreeForm Session 并行执行
3. 提取子 Session 的 Synthesis 结果作为精炼摘要
4. 聚合所有子任务结果生成最终报告

### API
通过 Engine 暴露 `RunOrchestrate()` 方法。

## 3. Evaluator

### 设计
新组件 `Evaluator`，在 Synthesis 后评估报告质量。

### 评估维度
- 完整性：是否覆盖分析目标的各方面
- 准确性：结论是否有工具数据支撑
- 可操作性：建议是否具体

### 反馈循环
评估不达标时（score < 0.7），将 Evaluator 反馈注入 Synthesizer 重新生成，最多 2 次。

## 回滚方案

- 并行工具调用：Planner 不返回 parallel 时自动退化为串行
- Orchestrator：独立入口 RunOrchestrate，不影响现有 RunAsk/RunAnalyze
- Evaluator：通过 Config.EnableEvaluation 开关控制，默认关闭

## 验证方案

1. `go build ./...` 编译通过
2. `go vet ./...` 无警告
3. `go test ./pkg/agent/...` 所有测试通过
