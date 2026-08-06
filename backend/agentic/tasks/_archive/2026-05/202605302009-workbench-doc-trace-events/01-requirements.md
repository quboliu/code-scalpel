# 01-requirements.md

## 任务背景

下一轮后置能力中，联网搜索、自动发现项目、DLP 和评论都需要可审计执行过程。现有 `GET /doc-creation/proposals/:id/trace` 只返回 session 和线性 steps，不能表达完整 execution graph、事件边、namespace、tool call 与 evidence 关联。

## 任务目标

- 新增 `agent_trace_events` / `agent_trace_edges` 模型和 AutoMigrate。
- Trace API 返回 events 与 edges，兼容现有 agent steps。
- 无持久化 trace events 的旧 proposal 可从 proposal/session/steps 合成 graph。
- Workbench Doc trace 面板展示 graph 摘要和事件列表。
- 为后续联网搜索、项目发现和 DLP 提供统一审计载体。

## 非目标

- 本阶段不重构 agent loop 全量写事件。
- 本阶段不实现联网搜索、项目发现或 DLP，只提供 trace graph 地基。

## 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | 模型 | AutoMigrate 包含 `AgentTraceEvent` / `AgentTraceEdge`。 |
| AC-2 | API | proposal trace response 返回 `events` 和 `edges`。 |
| AC-3 | 兼容 | 旧 session steps 可合成 events/edges。 |
| AC-4 | UI | evidence panel 展示 graph event/edge 数和事件摘要。 |
| AC-5 | 测试 | doccreation 单测覆盖 owned trace graph。 |
