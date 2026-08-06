# 需求分析

## Task ID
202603252300-agent-observability-metrics

## 需求背景

参考 Anthropic 对 Agent 系统的评估建议："除了顶层准确率外，建议收集其他指标，如单个工具调用和任务的总运行时间、工具调用总数、Token 总消耗量和工具错误。跟踪工具调用有助于揭示 Agent 常见的工作流程，并提供工具合并优化的机会。"

当前系统在 Agent 子系统方面完全缺失 Prometheus 指标和聚合可���化。

## 目标

1. 追踪 Agent 会话级别的总耗时、步骤数���成功率
2. 追踪每个工具的调用次数、耗时分布、错误率
3. 追踪 LLM Token 消耗（按 plan/synthesize 阶段）
4. 分析常见工具调用序列（工作流模式）
5. 在前端任务中心新增 "Agent 会话" Tab 展示以上数据

## 非目标

- 不改变现有 Agent 执行逻辑
- 不引入外部 tracing 系统（仅 Prometheus + DB 聚合）

## 验收标准

- [ ] `CompletionResult` 携带 Token 字段，LLM Provider 适配器传递 Token 数据
- [ ] `agent_sessions` / `agent_steps` 表包含新聚合字段
- [ ] Prometheus `/metrics` 端点暴露 `codescalpel_agent_*` 指标
- [ ] 后端新增 `/api/v1/observability/summary` 和 `/api/v1/observability/agent` 端点
- [ ] 前端任务中心包含 "Agent 会话" Tab，展示指标卡片、工具统计表、Token 消耗、工作流模式、最近会话列表
- [ ] `go build`, `go test`, `npm run build` 全部通过
