# 交付总结：Agent 框架演进 Phase 5 — 评估框架

## 变更说明

### 改了什么

1. **评估框架核心**（framework.go）
   - `EvalTask`：评估任务定义（ID/目标/策略/Grader 列表）
   - `GraderSpec`：Grader 规格（类型/目标/权重/阈值）
   - `TrialResult`：单次试验结果
   - `EvalMetrics`：聚合指标（pass@k / pass^k / 平均分/步数/耗时）
   - `LoadTasks()`：从 JSON 文件加载任务集
   - `ComputeMetrics()`：从试验结果计算 pass@k / pass^k

2. **Code-Based Graders**（graders.go）
   - 8 种 Grader 类型：
     - `contains` / `not_contains`：字段子串匹配
     - `structure`：Markdown 结构检查（标题/列表/表格/最小长度）
     - `step_count`：步数范围验证
     - `tool_used`：工具使用验证（仅计成功调用）
     - `no_error`：无错误验证
     - `status`：Session 状态验证
     - `has_steps`：至少有步骤
   - `GradeAll()`：多 Grader 加权评分 + 通过判定（≥ 0.6）

3. **初始任务集**（tasks/*.json，共 20 任务）
   - 架构审查 4 任务
   - 安全扫描 3 任务
   - 自由探索 5 任务
   - 质量/性能 3 任务
   - 边界场景 5 任务

4. **CI 集成**（ci.yml）
   - 新增 `agent-eval` job，运行评估框架测试

### 改了哪些文件

| 文件 | 类型 |
|------|------|
| `tests/agent_evals/framework.go` | 新建 |
| `tests/agent_evals/graders.go` | 新建 |
| `tests/agent_evals/eval_test.go` | 新建 |
| `tests/agent_evals/tasks/architecture.json` | 新建 |
| `tests/agent_evals/tasks/security.json` | 新建 |
| `tests/agent_evals/tasks/freeform.json` | 新建 |
| `tests/agent_evals/tasks/quality.json` | 新建 |
| `tests/agent_evals/tasks/edge.json` | 新建 |
| `.github/workflows/ci.yml` | 修改 |

## 闭环验收

| 验收项 | 状态 |
|--------|------|
| 评估框架可加载任务/评分 | ✅ |
| 8 种 Code-Based Grader | ✅ |
| 20 个初始评估任务 | ✅ |
| pass@k / pass^k 指标计算 | ✅ |
| CI agent-eval job | ✅ |
| 所有现有测试通过 | ✅ |

## 后续待办

- 接入真实 Agent 执行的端到端评估（需要 Neo4j + 测试项目数据）
- 增加 LLM Grader（评估报告语义质量）
- 评估结果历史对比和回归检测
- 扩充任务集至 50+
