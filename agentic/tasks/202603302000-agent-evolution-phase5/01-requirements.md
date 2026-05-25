# 需求分析：Agent 框架演进 Phase 5 — 评估框架

## 需求背景

Phase 1-4 引入了大量新能力（Think Tool、并行调用、Orchestrator、Session Relay）。需要建立评估体系来度量这些改进的实际效果，并防止后续变更导致回归。

参考 Anthropic *Demystifying Evals*：评估驱动开发、pass@k / pass^k 双指标、Code/LLM/Human 三种 Grader。

## 目标

1. **评估框架核心**：可执行的评估任务定义 + 多种 Grader + 指标计算
2. **初始任务集**：20+ 评估任务覆盖主要场景
3. **CI 集成**：Agent 代码变更时自动运行评估，检查回归

## 非目标

- 不涉及 LLM Grader（需要 LLM API 调用，成本高，不适合 CI）
- 不涉及 Human Grader
- 本阶段仅实现 Code-Based Grader

## 影响范围

| 文件 | 变更类型 |
|------|----------|
| `tests/agent_evals/` | 新建：评估框架 |
| `tests/agent_evals/framework.go` | 新建：核心类型和运行器 |
| `tests/agent_evals/graders.go` | 新建：Code-Based Grader |
| `tests/agent_evals/tasks/` | 新建：评估任务定义 |
| `tests/agent_evals/eval_test.go` | 新建：可执行的评估测试 |
| `.github/workflows/ci.yml` | 修改：增加 agent eval job |

## 验收标准

1. 评估框架可定义任务、运行、评分
2. Code-Based Grader 可验证输出结构和关键断言
3. 初始任务集包含 20+ 任务
4. CI workflow 在 agent 代码变更时触发评估
5. `go test ./tests/agent_evals/...` 可运行
