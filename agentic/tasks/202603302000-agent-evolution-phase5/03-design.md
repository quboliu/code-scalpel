# 方案设计：Phase 5

## 评估框架核心
- `framework.go`：EvalTask / TrialResult / EvalMetrics / ComputeMetrics
- `graders.go`：8 种 Code-Based Grader（contains/not_contains/structure/step_count/tool_used/no_error/status/has_steps）
- `eval_test.go`：框架自身的单元测试

## 任务集
JSON 文件分类存放在 `tests/agent_evals/tasks/`：
- architecture.json（4 任务）
- security.json（3 任务）
- freeform.json（5 任务）
- quality.json（3 任务）
- edge.json（5 任务）
共 20 任务。

## CI 集成
在 `.github/workflows/ci.yml` 增加 `agent-eval` job。

## 回滚方案
评估框架完全独立，删除 `tests/agent_evals/` 和 CI job 即可。
